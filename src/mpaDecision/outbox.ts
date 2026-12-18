import { DatabaseSync } from 'node:sqlite';
import { smtpMailer } from '../mailer';
import type { Mailer, OutgoingAttachment, OutgoingEmail } from '../mailer';
import { ContactStore } from '../contactStore';
import { mailTargets, readMpaRoutingSettings, uniqueEmails } from '../mpaRouting';
import type { MpaRoutingSettings } from '../mpaRouting';
import { DECISION_SOURCES, PmsGrantAmounts } from './actions';

// Emails logged on the Emails tab with this template type (N-04 Decision to PMS).
const DECISION_TEMPLATE_TYPE = 'Payment Request Decision';

export interface DecisionRequestRow {
  id: number;
  ref: string | null;
  documentNumber: string | null;
  assigned: string | null;
  status: string;
  fromAddress: string;
  toAddresses: string;
  ccAddresses: string;
  subject: string;
  bodyText: string;
  sentAt: string;
}

// A decision email waiting in pam_email_outbox (ST-028 durable outbox). The log fields match the shape that
// ContactStore.completeEmailAudit writes to pam_email_sent; `mail` is what the mailer needs (attachments are read at send time).
interface DecisionOutboxPayload {
  decisionRequestId: number;
  paymentRequestRef: string;
  grantIds: number[];
  recipient: string;
  senderName: string;
  senderEmail: string;
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  body: string;
  templateType: string;
  testMode: boolean;
  sentAt: string;
  // AB#ST-009, criterion 1: the signed-in user whose action sent the email (written as the user of the "Sent Email" event).
  actor?: string;
  mail: { from: { name: string; email: string }; to: string[]; cc: string[]; subject: string; text: string };
}

interface OutboxEntry {
  id: number;
  payload: string;
  state: string;
}

// The request is found by its Request ID (REQUEST_REF); the caller has already checked that the actor may see it.
export function loadDecisionRequest(db: DatabaseSync, requestRef: string): DecisionRequestRow {
  const row = db
    .prepare(
      `SELECT r.ID AS id, r.REQUEST_REF AS ref, r.ROUTED_DOCUMENT_NUMBER AS documentNumber, r.ASSIGNED_EMAILS AS assigned,
              COALESCE(r.STATUS, '') AS status,
              e.FROM_ADDRESS AS fromAddress, e.TO_ADDRESSES AS toAddresses, e.CC_ADDRESSES AS ccAddresses,
              e.SUBJECT AS subject, e.BODY_TEXT AS bodyText, e.RECEIVED_AT AS sentAt
       FROM PAM_WF_PAYMENT_REQUEST r
       JOIN PAM_EMAIL_RECEIVED e ON e.ID = r.EMAIL_RECEIVED_ID
       WHERE r.REQUEST_REF = ?
       ORDER BY r.ID
       LIMIT 1`
    )
    .get(requestRef) as unknown as DecisionRequestRow | undefined;
  if (!row) throw new Error('Payment request not found.');
  return row;
}

function loadOriginalAttachments(db: DatabaseSync, requestId: number): OutgoingAttachment[] {
  const rows = db
    .prepare(
      `SELECT a.FILE_NAME AS filename, a.CONTENT_TYPE AS contentType, a.CONTENT AS content
       FROM PAM_WF_PAYMENT_REQUEST_ATTACHMENT l
       JOIN PAM_EMAIL_RECEIVED_ATTACHMENT a ON a.ID = l.EMAIL_RECEIVED_ATTACHMENT_ID
       WHERE l.REQUEST_ID = ?
       ORDER BY a.ID`
    )
    .all(requestId) as unknown as { filename: string; contentType: string; content: Uint8Array }[];
  return rows.map((a) => ({ filename: a.filename, contentType: a.contentType, content: a.content }));
}

// AB#ST-030, criterion 2 (BR-MPA-06): the PMS amounts of the grant's document number, read from the grant summary's PMS
// financial lines (grant_pms_fco_line: authorized, charged, disbursed and expired columns). Every line that holds the
// document number is added up (the document number total, across the grants it is shared by); a NULL expired value is
// left out of the sum. Empty when no line holds the document number, or when the table does not exist yet.
function readGrantPmsAmounts(db: DatabaseSync, documentNumber: string): PmsGrantAmounts {
  const empty: PmsGrantAmounts = { authorized: '', charged: '', disbursed: '', expired: '' };
  const doc = documentNumber.trim();
  if (doc === '') return empty;
  const hasLines = db
    .prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'grant_pms_fco_line'")
    .get();
  if (!hasLines) return empty;
  // An aggregate without GROUP BY always returns one row; SUM over no lines is NULL, which reads as ''.
  const row = db
    .prepare(
      `SELECT COALESCE(CAST(SUM(authorized) AS TEXT), '') AS authorized, COALESCE(CAST(SUM(charged) AS TEXT), '') AS charged,
              COALESCE(CAST(SUM(disbursed) AS TEXT), '') AS disbursed, COALESCE(CAST(SUM(expired) AS TEXT), '') AS expired
       FROM grant_pms_fco_line WHERE document_number = ?`
    )
    .get(doc) as unknown as PmsGrantAmounts | undefined;
  return row ? { ...empty, ...row } : empty;
}

// AB#ST-030, criteria 1-2 (BR-MPA-06, BR-MPA-29): stores the decision status, its source ("In App" or "Email"), the
// decision user and time, and the PMS totals (authorized, charged, disbursed, expired) of the grant the document number
// belongs to, as they are at this moment. Runs inside the caller's transaction, so it is saved with the decision.
// The stored columns are the decision snapshot; the source is not shown on screen.
export function storeDecisionSnapshot(
  db: DatabaseSync,
  requestId: number,
  status: string,
  source: string,
  user: string,
  nowIso: string,
  documentNumber: string,
  // AB#PAM-11, criterion 5: the decision note ('' when none was entered).
  note: string = ''
): void {
  if (!DECISION_SOURCES.includes(source)) throw new Error('Invalid decision source.');
  const amounts = readGrantPmsAmounts(db, documentNumber.trim());
  db.prepare(
    `UPDATE PAM_WF_PAYMENT_REQUEST
     SET STATUS = ?, DECISION_SOURCE = ?, DECISION_USER = ?, DECISION_AT = ?,
         PMS_AUTHORIZED_AMOUNT = ?, PMS_CHARGED_AMOUNT = ?, PMS_DISBURSED_AMOUNT = ?, PMS_EXPIRED_AMOUNT = ?, DECISION_NOTE = ?
     WHERE ID = ?`
  ).run(status, source, user, nowIso, amounts.authorized, amounts.charged, amounts.disbursed, amounts.expired, note, requestId);
}

// AB#PAM-11, criterion 5: the decision note field is stored in DECISION_DETAIL-sized text (255 characters at most).
export const DECISION_NOTE_MAX_LENGTH = 255;

// AB#PAM-11, criterion 5: the trimmed decision note of a decision; a note longer than the stored length is refused.
export function decisionNoteValue(note: string): string {
  const value = note.trim();
  if (value.length > DECISION_NOTE_MAX_LENGTH) throw new Error('Invalid decision note.');
  return value;
}

// N-04: "RE: [original subject]" to the PMS requester, owners in CC, body with the decision values and the original email.
// The caller chooses the recipients (test mode is applied there, AB#ST-026).
export function buildDecisionEmail(
  requestRef: string,
  documentNumber: string,
  status: string,
  decisionUser: string,
  decisionDate: string,
  row: DecisionRequestRow,
  to: string[],
  cc: string[],
  settings: MpaRoutingSettings
): OutgoingEmail {
  const originalFields: [string, string][] = [
    ['From', row.fromAddress],
    ['Sent', row.sentAt],
    ['To', row.toAddresses],
    ['CC', row.ccAddresses],
    ['Subject', row.subject],
  ];
  const text = [
    'Hello,',
    '',
    `A decision has been made on your Payment Approval Request ${requestRef}.`,
    `Decision: ${status}`,
    `Document #: ${documentNumber}`,
    `Decision User: ${decisionUser}`,
    `Decision Date: ${decisionDate}`,
    '',
    'Thank you,',
    'PAM Support Team',
    '',
    '----- Original email -----',
    ...originalFields.map(([k, v]) => `${k}: ${v}`),
    '',
    row.bodyText,
  ].join('\n');
  return {
    from: { name: 'No Reply', email: settings.noReplyAddress },
    to,
    cc,
    bcc: [],
    subject: `RE: ${row.subject}`,
    text,
    attachments: [],
    // AB#ST-060, criterion 1: MPA email (test mode from pam.mpa.testMode).
    emailType: 'mpa',
  };
}

// Outbox payload for a decision email: the log fields first (as ContactStore reads them), then the mail itself.
export function decisionOutboxPayload(
  requestId: number,
  requestRef: string,
  email: OutgoingEmail,
  testMode: boolean,
  nowIso: string,
  actor: string
): DecisionOutboxPayload {
  return {
    decisionRequestId: requestId,
    paymentRequestRef: requestRef,
    grantIds: [],
    recipient: '',
    senderName: email.from.name,
    senderEmail: email.from.email,
    to: email.to.join('; '),
    cc: email.cc.join('; '),
    bcc: '',
    subject: email.subject,
    body: email.text,
    templateType: DECISION_TEMPLATE_TYPE,
    testMode,
    sentAt: nowIso,
    actor,
    mail: { from: email.from, to: email.to, cc: email.cc, subject: email.subject, text: email.text },
  };
}

// Sends one outbox entry, then logs it on the request's Emails tab. A pending entry is sent first; a sent entry
// (send succeeded earlier, logging did not finish) is only logged, so it is never sent twice.
// AB#ST-026, criterion 1 (FR-MPA-16): the recipients stored in the outbox are the real ones. The active settings are
// read here, just before the send: in test mode To is the test list and CC is cleared.
async function sendOutboxEntry(
  dbPath: string,
  store: ContactStore,
  entry: OutboxEntry,
  mailer: Mailer,
  env: Record<string, string | undefined>
): Promise<void> {
  const payload = JSON.parse(entry.payload) as DecisionOutboxPayload;
  if (entry.state === 'pending') {
    const settings = readMpaRoutingSettings(env);
    // Throws when test mode is on without a test list; the entry then stays pending and nothing is sent.
    const to = mailTargets(payload.mail.to, settings);
    const cc = settings.testMode ? [] : uniqueEmails(payload.mail.cc);
    const db = new DatabaseSync(dbPath);
    let attachments: OutgoingAttachment[];
    try {
      attachments = loadOriginalAttachments(db, payload.decisionRequestId);
    } finally {
      db.close();
    }
    await mailer({
      from: payload.mail.from,
      to,
      cc,
      bcc: [],
      subject: payload.mail.subject,
      text: payload.mail.text,
      attachments,
      // AB#ST-060, criterion 1: decision emails are MPA email (test mode from pam.mpa.testMode).
      emailType: 'mpa',
    });
    // The log shows the addresses the email was actually sent to.
    const sentPayload: DecisionOutboxPayload = {
      ...payload,
      to: to.join('; '),
      cc: cc.join('; '),
      testMode: settings.testMode,
      mail: { ...payload.mail, to, cc },
    };
    const update = new DatabaseSync(dbPath);
    try {
      update.prepare('UPDATE pam_email_outbox SET payload = ? WHERE id = ?').run(JSON.stringify(sentPayload), entry.id);
    } finally {
      update.close();
    }
    store.markEmailSent(entry.id);
  }
  store.completeEmailAudit(entry.id);
}

// ST-017 AC1 / ST-028: retries every decision email still in the outbox (never sent, or sent but not logged yet).
// Each entry is tried on its own, so one failing entry does not block the others. Returns the number that failed.
// AB#ST-026: the test-mode routing is read from env at send time.
export async function retryPendingDecisionEmails(
  dbPath: string,
  mailer: Mailer = smtpMailer,
  env: Record<string, string | undefined> = process.env
): Promise<number> {
  // Opening the store creates the outbox and log tables when they are missing.
  const store = new ContactStore(dbPath);
  let failed = 0;
  try {
    const db = new DatabaseSync(dbPath);
    let entries: OutboxEntry[];
    try {
      entries = db
        .prepare(
          `SELECT id, payload, state FROM pam_email_outbox
           WHERE state IN ('pending', 'sent') AND json_extract(payload, '$.decisionRequestId') IS NOT NULL
           ORDER BY id`
        )
        .all() as unknown as OutboxEntry[];
    } finally {
      db.close();
    }
    for (const entry of entries) {
      try {
        await sendOutboxEntry(dbPath, store, entry, mailer, env);
      } catch (err) {
        // The entry stays in the outbox for the next retry.
        failed += 1;
        // AB#ST-022, criterion 1 (NFR-AVL-05): the failure is logged. Only the outbox id and the error message are logged
        // (no addresses, subject or body).
        const reason = err instanceof Error ? err.message : 'unknown error';
        console.error(`Decision email ${entry.id} could not be sent and is queued for retry: ${reason}`);
      }
    }
  } finally {
    store.close();
  }
  return failed;
}
