import { DatabaseSync } from 'node:sqlite';
import type { Mailer, OutgoingEmail } from '../mailer';
import { MpaRoutingSettings, computeOwnerEmails, joinAssignedEmails, mailTargets, parseAssignedEmails, selectAssignmentRecipients, uniqueEmails } from './assignments';
import { calculateDueTime } from './dueTime';
import {
  AssignmentEmailDetails,
  DeadLetterOriginal,
  assertAssignmentEmailSettings,
  buildAssignmentEmail,
  buildDeadLetterEmail,
  formatEtDateTime,
  formatRequestedAmount,
} from './emails';
import { MpaRoutingDetails, findDocumentNumberSummary, loadGrantOwnerAssignments, loadProgramInboxEmails } from './lookup';
import { findRoutedDocumentNumberBySubaccountAndPayee } from './upstreamGrant';

// AC1-AC3 (FR-MPA-02): the routing input of a request: grant and owners found from its document number.
// Owners are the active primary GMS / GMO assignments of the grant plus the active Payment Review Inboxes of
// its grant program (BR-MPA-10 to 14). No grant (or no owner) gives an input that routes to Needs Routing.
// AB#ST-005, criterion 1: loadedGrantId is the grant just loaded from Upstream; it is used instead of a lookup.
// AB#ST-065, criterion 2: without a document number, the document number is found from the subaccount and payee pair.
export function resolveRoutingInput(
  db: DatabaseSync,
  details: MpaRoutingDetails,
  now: Date = new Date(),
  loadedGrantId: number | null = null
): RoutingInput {
  const documentNumber =
    details.documentNumber.trim() !== ''
      ? details.documentNumber
      : findRoutedDocumentNumberBySubaccountAndPayee(db, details.subaccountNumber ?? '', details.payeeAccountNumber ?? '');
  const base = {
    documentNumber,
    requestedAmount: details.requestedAmount,
  };
  // AB#ST-007, criterion 1 (BR-MPA-10): parsed document number -> PMS document number summary -> grant -> grant program.
  const summary = findDocumentNumberSummary(db, documentNumber);
  // AB#ST-007, criterion 3 (BR-MPA-11, split FAIN): the owners of every grant of the summary are combined.
  // The loaded grant (if any) is added to the summary grants; duplicates are removed.
  const grantIds = [...new Set([...(loadedGrantId !== null ? [loadedGrantId] : []), ...summary.map((g) => g.grantId)])];
  const fains: string[] = [];
  const recipients: string[] = [];
  const owners: string[] = [];
  for (const grantId of grantIds) {
    const grant = db
      .prepare('SELECT fain, grant_program AS grantProgram, recipient FROM grant_record WHERE id = ?')
      .get(grantId) as unknown as { fain: string; grantProgram: string | null; recipient: string | null } | undefined;
    if (!grant) continue;
    fains.push(grant.fain);
    // AB#PAM-14, G-JOB-06 (N-01, AC7): the Recipient Name of the email is the recipient of the grant record.
    if ((grant.recipient ?? '').trim() !== '') recipients.push(grant.recipient as string);
    // AB#ST-007, criterion 1 (BR-MPA-11): owners = primary GMS/GMO assignments of the grant + active inboxes of its program.
    owners.push(
      ...computeOwnerEmails(loadGrantOwnerAssignments(db, grantId), loadProgramInboxEmails(db, grant.grantProgram ?? '', now), now)
    );
  }
  if (fains.length === 0) return { ...base, grantNumber: null, owners: [], recipientName: '' };
  return {
    ...base,
    // AB#PAM-14, G-JOB-04 (N-01, AC3): several grant numbers are joined with ";" and no space.
    grantNumber: fains.join(';'),
    owners: uniqueEmails(owners),
    recipientName: [...new Set(recipients)].join(', '),
  };
}

export interface RoutingInput {
  // Grant number of the matched grant; null when no grant was found.
  grantNumber: string | null;
  documentNumber: string;
  // Owners from computeOwnerEmails.
  owners: readonly string[];
  // Recipient of the matched grant record(s).
  recipientName: string;
  requestedAmount: string;
}

export interface RoutingOutcome {
  status: 'Open' | 'Needs Routing';
  // Owners that are emailed by this routing.
  recipients: string[];
  // Emails to hand to the mailer (one assignment email to all recipients, or the dead-letter email).
  emails: OutgoingEmail[];
}

// AC1-AC3 (FR-MPA-02, PF-02): stores the owners of the request, writes "Request is Routed" and builds the
// assignment emails. Without a grant or without owners the request is Needs Routing and only the
// dead-letter email is built. Call inside the transaction that created the request; send the emails after it commits.
export function routePaymentRequest(
  db: DatabaseSync,
  requestId: number,
  input: RoutingInput,
  settings: MpaRoutingSettings,
  now: Date = new Date(),
  // AB#ST-009, criterion 1: the user who routed the request (Update Routing); "System" for the automatic intake routing.
  actor: string = 'System'
): RoutingOutcome {
  if (settings.noReplyAddress === '') throw new Error('MPA no-reply address is not configured.');
  const row = db
    .prepare(
      `SELECT r.REQUEST_REF AS ref, r.RECEIVED_AT AS receivedAt, r.DUE_AT AS dueAt,
              r.ASSIGNED_EMAILS AS assigned, r.ROUTED_DOCUMENT_NUMBER AS routedDocument,
              COALESCE(r.DECISION_KEY, '') AS decisionKey,
              e.FROM_ADDRESS AS fromAddress, e.TO_ADDRESSES AS toAddresses, e.CC_ADDRESSES AS ccAddresses,
              e.SUBJECT AS subject, e.BODY_TEXT AS bodyText, e.RECEIVED_AT AS sentAt
       FROM PAM_WF_PAYMENT_REQUEST r
       JOIN PAM_EMAIL_RECEIVED e ON e.ID = r.EMAIL_RECEIVED_ID
       WHERE r.ID = ?`
    )
    .get(requestId) as unknown as
    | {
        ref: string | null;
        receivedAt: string;
        dueAt: string | null;
        assigned: string | null;
        routedDocument: string | null;
        decisionKey: string;
        fromAddress: string;
        toAddresses: string;
        ccAddresses: string;
        subject: string;
        bodyText: string;
        sentAt: string;
      }
    | undefined;
  if (!row) throw new Error('Payment request not found.');

  const paymentRequestId = row.ref ?? '';
  const documentNumber = input.documentNumber.trim();
  const owners = uniqueEmails(input.owners);
  const routable = input.grantNumber !== null && owners.length > 0;
  const nowIso = now.toISOString();
  // ST-008 (PF-02) / AB#ST-006: the due time is 8:00 PM ET on the 3rd or 4th business day after receipt; kept once it is set.
  const dueAt = row.dueAt ?? calculateDueTime(new Date(row.receivedAt)).toISOString();
  // ST-008 AC1 (N-01): a routed request sends assignment emails, so the view and decision links must be valid first.
  if (routable) assertAssignmentEmailSettings(settings);
  // AC3 (FR-MPA-02): without a grant or owner the dead-letter email is the required notice, so its mailbox must be set.
  if (!routable && settings.deadLetterMailbox === '') {
    throw new Error('MPA dead-letter mailbox is not configured.');
  }
  // ST-009 AC1 (N-03): the dead-letter email carries <PAM_SUPPORT_MAILBOX>, so it must be configured before the status changes.
  if (!routable && settings.supportMailbox === '') {
    throw new Error('PAM support mailbox is not configured.');
  }

  // AB#ST-029, criterion 2: a Needs Routing request that matches a grant with owners returns to Open; without a match
  // it stays Needs Routing. Only a stored status is written (criterion 1). Both values are stored statuses
  // (paymentRequestAlerts.ts STORED_REQUEST_STATUSES), so they are written as literals here; paymentRequestAlerts is not
  // imported at runtime because it would break the CommonJS-compiled routing test loader.
  const status: 'Open' | 'Needs Routing' = routable ? 'Open' : 'Needs Routing';
  db.prepare(
    'UPDATE PAM_WF_PAYMENT_REQUEST SET STATUS = ?, ASSIGNED_EMAILS = ?, ROUTED_DOCUMENT_NUMBER = ?, DUE_AT = ? WHERE ID = ?'
  ).run(
    status,
    routable ? joinAssignedEmails(owners) : '',
    documentNumber,
    dueAt,
    requestId
  );

  // ST-001 AC2 / ST-008 N-01 / ST-009 N-03: the attachments of the original PMS email kept with this request.
  const attachments = db
    .prepare(
      `SELECT a.FILE_NAME AS filename, a.CONTENT_TYPE AS contentType, a.CONTENT AS content
       FROM PAM_WF_PAYMENT_REQUEST_ATTACHMENT l
       JOIN PAM_EMAIL_RECEIVED_ATTACHMENT a ON a.ID = l.EMAIL_RECEIVED_ATTACHMENT_ID
       WHERE l.REQUEST_ID = ?
       ORDER BY a.ID`
    )
    .all(requestId) as unknown as { filename: string; contentType: string; content: Uint8Array }[];
  const originalEmail = {
    from: row.fromAddress,
    // AB#PAM-14, G-JOB-08 / G-JOB-10 (N-01, N-03): the Sent value is shown as "12/15/2026 12:37 PM EST".
    sent: formatEtDateTime(row.sentAt),
    to: row.toAddresses,
    cc: row.ccAddresses,
    subject: row.subject,
    text: row.bodyText,
  };

  if (!routable) {
    // ST-009 AC1 (N-03): dead-letter email with the N-03 body and the original email. It goes to the mailbox in
    // pam.mpa.deadLetterMailbox; AB#ST-026, criterion 1 (FR-MPA-16): in test mode only to the test list (mailTargets).
    const original: DeadLetterOriginal = { ...originalEmail, attachments };
    const targets = mailTargets([settings.deadLetterMailbox], settings);
    const emails = targets.map((to) => buildDeadLetterEmail(paymentRequestId, settings, to, original));
    return { status: 'Needs Routing', recipients: [], emails };
  }

  // ST-012 criterion 5 / AB#ST-009, criterion 1: the routing is stored with its actor ("System" for automatic routing).
  db.prepare('INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR) VALUES (?, ?, ?, ?)').run(
    requestId,
    'Request is Routed',
    nowIso,
    actor.trim() || 'System'
  );

  const recipients = selectAssignmentRecipients(
    { owners: parseAssignedEmails(row.assigned), documentNumber: row.routedDocument ?? '' },
    { owners, documentNumber }
  );
  const details: AssignmentEmailDetails = {
    paymentRequestId,
    decisionKey: row.decisionKey,
    // AB#PAM-14, G-JOB-03 (N-01, AC2): Date Received and Date Due By show date, time and zone ("12/15/2026 12:37 PM EST").
    // The due date is the 8:00 PM ET due time (AB#ST-006).
    receivedDate: formatEtDateTime(row.receivedAt),
    dueDate: formatEtDateTime(new Date(dueAt)),
    grantNumber: input.grantNumber ?? '',
    documentNumber,
    recipientName: input.recipientName,
    // AB#PAM-14, G-JOB-05 (N-01, AC4): the amount is shown as currency, "$12,545.00".
    requestedAmount: formatRequestedAmount(input.requestedAmount),
    original: originalEmail,
    attachments,
  };
  // N-01: no email when there is nobody new to notify; otherwise one email with all the new recipients in To
  // (the test list in test mode).
  // AB#PAM-14, G-JOB-01 (N-01, AC1): one assignment email to all recipients.
  const targets = recipients.length === 0 ? [] : mailTargets(recipients, settings);
  return {
    status: 'Open',
    recipients,
    emails: targets.length === 0 ? [] : [buildAssignmentEmail(details, targets, settings)],
  };
}

// Sends the emails built by routePaymentRequest, in order, through the mailer.
// AB#ST-010, criterion 1 (NFR-AUD-02): onSent runs after each email is sent, before the next one, so every email that
// went out can be logged even when a later send fails.
export async function sendRoutingEmails(
  emails: readonly OutgoingEmail[],
  mailer: Mailer,
  onSent?: (email: OutgoingEmail) => void
): Promise<void> {
  for (const email of emails) {
    await mailer(email);
    onSent?.(email);
  }
}
