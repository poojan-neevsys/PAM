import { DatabaseSync } from 'node:sqlite';
import { smtpMailer } from '../mailer';
import type { Mailer, OutgoingEmail } from '../mailer';
import { fetchMissingGrant, readMpaRoutingSettings, resolveRoutingInput, routePaymentRequest, storeUpstreamGrant } from '../mpaRouting';
import type { UpstreamGrantSource } from '../mpaRouting';
import { tableExists } from '../mpaRouting/lookup';
import { createUpstreamGrantSource } from '../upstreamGrantSource';
import { htmlBodyToText, matchGrantFound, parseMpaEmailDetails, parseMpaIntakeMessage, parseMpaRequestDetails, parseMpaRoutingDetails, readMpaRequestReasons } from './parse';
import { decideMpaIntake, receiveMpaEmail } from './receive';
import { storeFailedInboundEmail, storeRequestDetails, storeRequestedAmount, withRequestChanges } from './requests';
import { ROUTING_SAVED_EMAIL_NOT_SENT_MESSAGE } from './reroute';
import { sendAuditedRoutingEmails } from './routingEmails';
import { MpaIntakeResult, ensureMpaIntakeSchema, readMpaIntakeSettings } from './schema';

// AC1 (ST-001): intake boundary. Loads the pam.mpa.* settings, ensures the intake tables and
// hands one email to receiveMpaEmail. Used by the mail-transport entry point (mpaIntakeCli.ts).
// ST-003 AC4/AC5 (FR-MPA-02, PF-02, ST-008): the request is routed inside the creation transaction
// (routePaymentRequest), and the routing emails are sent only after that transaction has committed.
// The grant and its owners come from the document number in the intake details (resolveRoutingInput).
// The initial status passed to receiveMpaEmail is replaced by the routing result.
export async function processMpaIntakeMessage(
  dbPath: string,
  raw: unknown,
  env: Record<string, string | undefined> = process.env,
  mailer: Mailer = smtpMailer,
  // AB#ST-005, criterion 1: Upstream source for a grant that is not in PAM yet; configured from PAM_UPSTREAM_INGEST_URL
  // (null when no endpoint is configured; routing then fails when a grant must be loaded).
  upstream: UpstreamGrantSource | null = createUpstreamGrantSource(env),
  // AB#PAM-24, criterion 2: the time the email counts as received (the Simulate PMS email page sets it; a real email uses now).
  // The due date of the request is set from this time.
  receivedAt: Date = new Date()
): Promise<MpaIntakeResult> {
  const settings = readMpaIntakeSettings(env);
  const routingSettings = readMpaRoutingSettings(env);
  const email = parseMpaIntakeMessage(raw);
  // AB#ST-002, criteria 1-4: the values parsed from the subject and body are the source of truth for this
  // intake flow. Transport values are used only when parsing finds no value.
  // AB#ST-002, criterion 1: the plain-text body is searched; when it is empty the HTML body's text is searched instead.
  const searchBody = email.textBody.trim() !== '' ? email.textBody : htmlBodyToText(email.htmlBody);
  const parsed = parseMpaEmailDetails(email.subject, searchBody, readMpaRequestReasons(env));
  const transportDetails = parseMpaRoutingDetails(raw);
  const details = {
    ...transportDetails,
    documentNumber: parsed.documentNumber || transportDetails.documentNumber,
    requestedAmount: parsed.requestedAmount || transportDetails.requestedAmount,
  };
  const transportRequestDetails = parseMpaRequestDetails(raw);
  const requestDetails = {
    ...transportRequestDetails,
    requestReason: parsed.requestReason || transportRequestDetails.requestReason,
    subaccountNumber: parsed.subaccountNumber || transportRequestDetails.subaccountNumber,
    payeeAccountNumber: parsed.payeeAccountNumber || transportRequestDetails.payeeAccountNumber,
  };
  const pending: OutgoingEmail[] = [];
  const db = new DatabaseSync(dbPath);
  let result: MpaIntakeResult;
  try {
    ensureMpaIntakeSchema(db);
    // AB#ST-005, criterion 1 (BR-MPA-64): only an email that will be processed asks Upstream, and only for a grant
    // that is not in PAM. The Upstream grant is fetched before the transaction and loaded inside it, before routing.
    const upstreamGrant =
      decideMpaIntake(email, settings) === 'processed'
        ? await fetchMissingGrant(db, details.documentNumber, upstream)
        : null;
    result = receiveMpaEmail(db, settings, email, receivedAt, matchGrantFound(email), (requestId) => {
      // ST-012 criterion 5: the intake details and the initial routing are recorded as field changes.
      const routing = withRequestChanges(db, requestId, 'System', new Date().toISOString(), () => {
        storeRequestedAmount(db, requestId, details.requestedAmount);
        storeRequestDetails(db, requestId, requestDetails);
        // AB#ST-005, criterion 1: the grant is loaded first, then the request is routed.
        const loadedGrantId = upstreamGrant ? storeUpstreamGrant(db, upstreamGrant, details.documentNumber) : null;
        // AB#ST-065, criterion 2: the subaccount and payee pair routes the request when the email gives no document number.
        return routePaymentRequest(
          db,
          requestId,
          resolveRoutingInput(
            db,
            {
              ...details,
              subaccountNumber: requestDetails.subaccountNumber,
              payeeAccountNumber: requestDetails.payeeAccountNumber,
            },
            new Date(),
            loadedGrantId
          ),
          routingSettings
        );
      });
      pending.push(...routing.emails);
    });
  } catch (err) {
    // AB#ST-010, criterion 1 (NFR-AUD-02): the email is kept even when its processing failed (the intake was rolled back).
    // A failure to keep it does not hide the original error.
    try {
      storeFailedInboundEmail(db, email, new Date());
    } catch {
      // Details of the message are not kept in the job log.
    }
    throw err;
  } finally {
    db.close();
  }
  // The transaction has committed; only now are the routing emails sent (PF-02, N-01).
  // AB#ST-010, criterion 1 (NFR-AUD-02): each routing email is audited through the outbox, before and after its send.
  // Routing emails exist only for a processed email, which always has a payment request.
  if (result.requestId !== null) {
    try {
      await sendAuditedRoutingEmails(dbPath, result.requestId, pending, mailer, routingSettings.testMode);
    } catch {
      // AB#R-62, criterion 2: the request is saved and only its email failed. The error carries the request reference so the
      // Simulate PMS email page can show the yellow notice with a link to that request (criterion 3: a save failure still throws
      // the plain error above and keeps the red message).
      throw Object.assign(new Error(ROUTING_SAVED_EMAIL_NOT_SENT_MESSAGE), { paymentRequestId: result.paymentRequestId });
    }
  }
  return result;
}

// AB#PAM-24, criterion 1: real document numbers for the Simulate PMS email test cases, read from the grant data PAM holds.
// inReview: a document number whose grant has owners (assignments). returnOfFunds: a document number of one grant.
// twoGrants: a document number that belongs to two or more grants (null when none exists).
export interface SimulationDocuments {
  inReview: string | null;
  returnOfFunds: string | null;
  twoGrants: string | null;
}

export function findSimulationDocuments(dbPath: string): SimulationDocuments {
  const db = new DatabaseSync(dbPath);
  try {
    const empty: SimulationDocuments = { inReview: null, returnOfFunds: null, twoGrants: null };
    const tables = ['grant_document_budget', 'grant_alert', 'grant_ffr_report', 'grant_upstream_document'].filter((t) =>
      tableExists(db, t)
    );
    if (tables.length === 0) return empty;
    // Every (document number, grant) pair PAM holds, with the document number trimmed.
    const pairs = `SELECT DISTINCT TRIM(document_number) AS doc, grant_id AS grantId FROM (${tables
      .map((t) => `SELECT document_number, grant_id FROM ${t}`)
      .join(' UNION ALL ')}) WHERE TRIM(document_number) <> ''`;
    const first = (sql: string): string | null => {
      const row = db.prepare(sql).get() as unknown as { doc: string } | undefined;
      return row ? String(row.doc) : null;
    };
    const twoGrants = first(`SELECT doc FROM (${pairs}) GROUP BY doc HAVING COUNT(*) >= 2 ORDER BY doc LIMIT 1`);
    const returnOfFunds = first(`SELECT doc FROM (${pairs}) GROUP BY doc HAVING COUNT(*) = 1 ORDER BY doc LIMIT 1`);
    const inReview = tableExists(db, 'grant_assignment')
      ? first(
          `SELECT p.doc AS doc FROM (${pairs}) p WHERE EXISTS (SELECT 1 FROM grant_assignment a WHERE a.grant_id = p.grantId) ORDER BY p.doc LIMIT 1`
        )
      : null;
    return { inReview, returnOfFunds, twoGrants };
  } finally {
    db.close();
  }
}
