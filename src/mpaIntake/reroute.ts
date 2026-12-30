import { DatabaseSync } from 'node:sqlite';
import { smtpMailer } from '../mailer';
import type { Mailer, OutgoingEmail } from '../mailer';
import { fetchMissingGrant, isValidEmailAddress, parseAssignedEmails, readMpaRoutingSettings, resolveRoutingInput, routePaymentRequest, storeUpstreamGrant, uniqueEmails } from '../mpaRouting';
import type { UpstreamGrantSource } from '../mpaRouting';
import { createUpstreamGrantSource } from '../upstreamGrantSource';
import { isDecidedRequest } from '../paymentRequestAlerts';
import { parseMpaRoutingDetails } from './parse';
import { readRequestChangeState, storeRequestedAmount, withRequestChanges } from './requests';
import { sendAuditedRoutingEmails } from './routingEmails';
import { ensureMpaIntakeSchema } from './schema';

// AB#R-62, criterion 1: the message of a change that is saved but whose email could not be sent. It must match
// SAVED_EMAIL_NOT_SENT_MESSAGE in routes/paymentDecisions.ts, which shows the yellow "Saved" notice.
export const ROUTING_SAVED_EMAIL_NOT_SENT_MESSAGE = 'The decision was saved, but the email to PMS could not be sent. It will be retried.';

// ST-028 (PERM-18) guard and AB#ST-029, criterion 3 (BR-MPA-05): refuses a reroute before any change or Upstream call.
// A decided request (Approved, Rejected, Cancelled, Return of Funds) is read-only, whether or not a guard was passed.
function assertRerouteAllowed(db: DatabaseSync, requestId: number, guard?: (db: DatabaseSync, requestId: number) => void): void {
  guard?.(db, requestId);
  const stored = db
    .prepare("SELECT COALESCE(STATUS, '') AS status FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?")
    .get(requestId) as unknown as { status: string } | undefined;
  if (stored && isDecidedRequest({ status: stored.status, decision: '' })) throw new Error('Action not allowed.');
}

// AB#ST-015, criteria 3 and 7 (FR-MPA-07): the Update Routing values that come with a re-route. subaccountNumber and
// payeeAccountNumber are stored when both are given; ownerEmails, when given, are the owners the user confirmed. Missing
// fields leave the stored values and the routed owners as they are.
interface RoutingChange {
  subaccountNumber: string | null;
  payeeAccountNumber: string | null;
  owners: string[] | null;
}

// AB#ST-015, criterion 7: true when both lists hold the same addresses (case-insensitive, order ignored).
function sameEmailSet(a: readonly string[], b: readonly string[]): boolean {
  const left = new Set(a.map((e) => e.trim().toLowerCase()));
  const right = new Set(b.map((e) => e.trim().toLowerCase()));
  if (left.size !== right.size) return false;
  return [...left].every((e) => right.has(e));
}

function parseRoutingChange(raw: unknown): RoutingChange {
  const m = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const account = (key: string): string | null => {
    const v = m[key];
    if (v === undefined || v === null) return null;
    if (typeof v !== 'string' || v.length > 100) throw new Error('Invalid intake message.');
    return v.trim();
  };
  const ownersRaw = m.ownerEmails;
  let owners: string[] | null = null;
  if (ownersRaw !== undefined && ownersRaw !== null) {
    if (!Array.isArray(ownersRaw) || !ownersRaw.every((o) => typeof o === 'string' && isValidEmailAddress(o))) {
      throw new Error('Invalid intake message.');
    }
    owners = uniqueEmails(ownersRaw as string[]);
  }
  return { subaccountNumber: account('subaccountNumber'), payeeAccountNumber: account('payeeAccountNumber'), owners };
}

// AB#ST-015, criterion 3 (FR-MPA-07): the subaccount and payee account numbers of the request. Runs inside the caller's
// transaction, so the history records the change (withRequestChanges).
function storeRoutingAccounts(db: DatabaseSync, requestId: number, subaccountNumber: string, payeeAccountNumber: string): void {
  db.prepare('UPDATE PAM_WF_PAYMENT_REQUEST SET SUBACCOUNT_NUMBER = ?, PAYEE_ACCOUNT_NUMBER = ? WHERE ID = ?').run(
    subaccountNumber,
    payeeAccountNumber,
    requestId
  );
}

// ST-008 AC2/AC3 (FR-MPA-02, PF-02, BR-MPA-14): routes an existing request again (routing change). The
// previous owners and document number stored on the request decide who is emailed. The routing is
// committed before the emails are sent. Returns the routing status and the addresses that were notified.
// ST-012 criterion 5: the changed fields (status, requested amount, document number, owners) are recorded in the
// request history with the actor (automation when none is given, stored as "System").
export async function rerouteMpaPaymentRequest(
  dbPath: string,
  requestId: number,
  raw: unknown,
  env: Record<string, string | undefined> = process.env,
  mailer: Mailer = smtpMailer,
  actor: string = 'System',
  // ST-028 (PERM-18), criterion 2: optional check run inside the transaction before any change; it throws to refuse.
  guard?: (db: DatabaseSync, requestId: number) => void,
  // AB#ST-005, criterion 1: Upstream source for a grant that is not in PAM yet; configured from PAM_UPSTREAM_INGEST_URL
  // (null when no endpoint is configured; routing then fails when a grant must be loaded).
  upstream: UpstreamGrantSource | null = createUpstreamGrantSource(env)
): Promise<{ status: 'Open' | 'Needs Routing'; recipients: string[] }> {
  if (!Number.isInteger(requestId) || requestId < 1) throw new Error('Invalid payment request.');
  const routingSettings = readMpaRoutingSettings(env);
  const details = parseMpaRoutingDetails(raw);
  const change = parseRoutingChange(raw);
  let emails: OutgoingEmail[] = [];
  let outcome: { status: 'Open' | 'Needs Routing'; recipients: string[] } = { status: 'Needs Routing', recipients: [] };
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    // Authorization (guard) and the decided-status check run before the Upstream call, so a refused reroute does not
    // send the document number to Upstream.
    assertRerouteAllowed(db, requestId, guard);
    // AB#ST-005, criterion 1 (BR-MPA-64): the grant is requested from Upstream before the transaction starts; it is loaded
    // inside the transaction, before the request is routed.
    const upstreamGrant = await fetchMissingGrant(db, details.documentNumber, upstream);
    db.exec('BEGIN');
    try {
      // The check is repeated inside the transaction, before any write.
      assertRerouteAllowed(db, requestId, guard);
      const routing = withRequestChanges(db, requestId, actor, new Date().toISOString(), () => {
        storeRequestedAmount(db, requestId, details.requestedAmount);
        // AB#ST-015, criterion 3 (FR-MPA-07): the subaccount and payee account numbers are stored when both are given.
        if (change.subaccountNumber !== null && change.payeeAccountNumber !== null) {
          storeRoutingAccounts(db, requestId, change.subaccountNumber, change.payeeAccountNumber);
        }
        // AB#ST-005, criterion 1: the grant is loaded first, then the request is routed.
        const loadedGrantId = upstreamGrant ? storeUpstreamGrant(db, upstreamGrant, details.documentNumber) : null;
        const input = resolveRoutingInput(db, details, new Date(), loadedGrantId);
        // AB#ST-015, criteria 3 and 7 (FR-MPA-07, FR-MPA-02): the owners the user changed are the owners of the request
        // (assumption, see summary). When the owner list is the stored list (for example no owner rows and no stored owners),
        // it is not an override: the owners resolved by FR-MPA-02 for the matched grant are kept. An emptied list of stored
        // owners is an intentional removal of all owners.
        const storedOwners = parseAssignedEmails(readRequestChangeState(db, requestId).owners);
        const ownerOverride =
          change.owners !== null && !sameEmailSet(change.owners, storedOwners) ? change.owners : null;
        return routePaymentRequest(
          db,
          requestId,
          ownerOverride === null ? input : { ...input, owners: ownerOverride },
          routingSettings,
          new Date(),
          actor
        );
      });
      db.exec('COMMIT');
      emails = routing.emails;
      outcome = { status: routing.status, recipients: routing.recipients };
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  } finally {
    db.close();
  }
  // AB#ST-010, criterion 1 (NFR-AUD-02): each routing email is audited through the outbox, before and after its send.
  // AB#R-62, criterion 1: the routing is already committed, so a failed email is reported as "saved, email not sent" (the same
  // message as the Confirm Return of Funds path in mpaDecision/update.ts), not as a failed update.
  try {
    await sendAuditedRoutingEmails(dbPath, requestId, emails, mailer, routingSettings.testMode, actor);
  } catch {
    throw new Error(ROUTING_SAVED_EMAIL_NOT_SENT_MESSAGE);
  }
  return outcome;
}
