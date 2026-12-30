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

// AB#R-71, criterion 2: a payment request email (assignment, needs-routing or other request email) written by
// beginPaymentRequestEmailAudit (stores/payments.ts). Its attachments are kept in the entry, base64 encoded.
interface RoutingOutboxPayload {
  kind: 'paymentRequest';
  ref: string;
  senderName: string;
  senderEmail: string;
  to: string[];
  cc: string[];
  subject: string;
  body: string;
  templateType: string;
  testMode: boolean;
  actor?: string;
  sentAt: string;
  // The HTML part of the email (empty or missing when none); kept so a retried email has the same body as the first try.
  html?: string;
  attachments?: { filename: string; contentType: string; contentBase64: string }[];
}

function isRoutingPayload(payload: DecisionOutboxPayload | RoutingOutboxPayload): payload is RoutingOutboxPayload {
  return (payload as RoutingOutboxPayload).kind === 'paymentRequest';
}

// The addresses, subject and text of either kind of outbox entry, as the mailer needs them.
function outboxMail(payload: DecisionOutboxPayload | RoutingOutboxPayload): {
  from: { name: string; email: string };
  to: string[];
  cc: string[];
  subject: string;
  text: string;
} {
  if (isRoutingPayload(payload)) {
    return {
      from: { name: payload.senderName, email: payload.senderEmail },
      to: payload.to,
      cc: payload.cc,
      subject: payload.subject,
      text: payload.body,
    };
  }
  return payload.mail;
}

function routingAttachments(payload: RoutingOutboxPayload): OutgoingAttachment[] {
  return (payload.attachments ?? []).map((a) => ({
    filename: a.filename,
    contentType: a.contentType,
    content: Buffer.from(a.contentBase64, 'base64'),
  }));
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
async function sendOutboxEntryOnce(
  dbPath: string,
  store: ContactStore,
  entry: OutboxEntry,
  mailer: Mailer,
  env: Record<string, string | undefined>
): Promise<void> {
  const payload = JSON.parse(entry.payload) as DecisionOutboxPayload | RoutingOutboxPayload;
  if (entry.state === 'pending') {
    const settings = readMpaRoutingSettings(env);
    const mail = outboxMail(payload);
    // Throws when test mode is on without a test list; the entry then stays pending and nothing is sent.
    const to = mailTargets(mail.to, settings);
    const cc = settings.testMode ? [] : uniqueEmails(mail.cc);
    // AB#R-71, criterion 1: the attachments are read at send time (decision: the original email's files; routing: stored in the entry).
    let attachments: OutgoingAttachment[];
    if (isRoutingPayload(payload)) {
      attachments = routingAttachments(payload);
    } else {
      const db = new DatabaseSync(dbPath);
      try {
        attachments = loadOriginalAttachments(db, payload.decisionRequestId);
      } finally {
        db.close();
      }
    }
    await mailer({
      from: mail.from,
      to,
      cc,
      bcc: [],
      subject: mail.subject,
      text: mail.text,
      // AB#R-71, criterion 1: a payment request email keeps its HTML part when it was stored with one.
      ...(isRoutingPayload(payload) && payload.html ? { html: payload.html } : {}),
      attachments,
      // AB#ST-060, criterion 1: decision emails are MPA email (test mode from pam.mpa.testMode).
      emailType: 'mpa',
    });
    // The log shows the addresses the email was actually sent to.
    const sentPayload: DecisionOutboxPayload | RoutingOutboxPayload = isRoutingPayload(payload)
      ? { ...payload, to, cc, testMode: settings.testMode }
      : {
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

// AB#R-71, criteria 2 and 3: the claim and first-try columns are added when they are missing (old databases keep working).
// A duplicate-column error means another run added the column first, so it is ignored.
function ensureOutboxRetryColumns(db: DatabaseSync): void {
  const columns = new Set(
    (db.prepare('PRAGMA table_info(pam_email_outbox)').all() as unknown as { name: string }[]).map((c) => c.name)
  );
  const missing: [string, string][] = [
    ['first_attempt_at', 'TEXT'],
    ['claimed_until', 'TEXT'],
  ];
  for (const [name, type] of missing) {
    if (columns.has(name)) continue;
    try {
      db.exec(`ALTER TABLE pam_email_outbox ADD COLUMN ${name} ${type}`);
    } catch {
      // Added by another run in the meantime.
    }
  }
}

// AB#R-71, criterion 2 (never send one email twice): a run claims an entry in the database before it sends or logs it.
// The claim is one UPDATE that succeeds only when no other run holds an unexpired claim, so overlapping runs in this or
// another process cannot both send the same email. A claim left by a run that stopped expires after the lease.
const CLAIM_LEASE_MS = 10 * 60 * 1000;

// AB#R-71, criterion 3: the first try of an email is recorded when it is first claimed (first_attempt_at, kept after that).
export function claimOutboxEntry(dbPath: string, id: number, now: Date): boolean {
  const nowIso = now.toISOString();
  const leaseUntil = new Date(now.getTime() + CLAIM_LEASE_MS).toISOString();
  const db = new DatabaseSync(dbPath);
  try {
    ensureOutboxRetryColumns(db);
    const result = db
      .prepare(
        `UPDATE pam_email_outbox
         SET claimed_until = ?, first_attempt_at = COALESCE(first_attempt_at, ?)
         WHERE id = ? AND state IN ('pending', 'sent') AND (claimed_until IS NULL OR claimed_until < ?)`
      )
      .run(leaseUntil, nowIso, id, nowIso);
    return Number(result.changes) === 1;
  } finally {
    db.close();
  }
}

// Releases the claim after a run ends. An entry that was sent and logged has been removed, so this changes nothing then.
export function releaseOutboxClaim(dbPath: string, id: number): void {
  const db = new DatabaseSync(dbPath);
  try {
    db.prepare('UPDATE pam_email_outbox SET claimed_until = NULL WHERE id = ?').run(id);
  } finally {
    db.close();
  }
}

// AB#R-71, criterion 3: a waiting email is tried for 24 hours after its first try (first_attempt_at; created_at for an
// entry never tried). After that it is marked Failed and is not tried again. Only pending entries expire; a sent entry is
// still logged. Returns the number expired.
export const EMAIL_RETRY_WINDOW_MS = 24 * 60 * 60 * 1000;

export function expireWaitingEmails(dbPath: string, now: Date = new Date()): number {
  const cutoff = new Date(now.getTime() - EMAIL_RETRY_WINDOW_MS).toISOString();
  const db = new DatabaseSync(dbPath);
  try {
    ensureOutboxRetryColumns(db);
    const result = db
      .prepare(
        `UPDATE pam_email_outbox SET state = 'failed', claimed_until = NULL
         WHERE state = 'pending' AND COALESCE(first_attempt_at, created_at) < ?`
      )
      .run(cutoff);
    return Number(result.changes);
  } finally {
    db.close();
  }
}

// Reads the current state of an outbox entry (undefined when it has been completed and removed).
function readOutboxEntry(dbPath: string, id: number): OutboxEntry | undefined {
  const db = new DatabaseSync(dbPath);
  try {
    return db.prepare('SELECT id, payload, state FROM pam_email_outbox WHERE id = ?').get(id) as unknown as
      | OutboxEntry
      | undefined;
  } finally {
    db.close();
  }
}

// AB#R-71, criteria 1, 2 and 4: claims the entry in the database (skipped when another run holds it), reads its state at
// send time (a run that finished first has already sent or removed it) and releases the claim when done. Failed entries
// are not sent. A send that throws leaves the entry pending for the next run.
async function sendOutboxEntry(
  dbPath: string,
  store: ContactStore,
  entry: OutboxEntry,
  mailer: Mailer,
  env: Record<string, string | undefined>
): Promise<void> {
  if (!claimOutboxEntry(dbPath, entry.id, new Date())) return;
  try {
    const current = readOutboxEntry(dbPath, entry.id);
    if (!current || current.state === 'failed') return;
    await sendOutboxEntryOnce(dbPath, store, current, mailer, env);
  } finally {
    releaseOutboxClaim(dbPath, entry.id);
  }
}

// ST-017 AC1 / ST-028 / AB#R-71, criteria 1-3: retries every waiting email still in the outbox (decision, assignment and
// needs-routing emails; never sent, or sent but not logged yet). Waiting emails older than 24 hours are marked Failed first.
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
    expireWaitingEmails(dbPath);
    const db = new DatabaseSync(dbPath);
    let entries: OutboxEntry[];
    try {
      entries = db
        .prepare(
          `SELECT id, payload, state FROM pam_email_outbox
           WHERE state IN ('pending', 'sent')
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
