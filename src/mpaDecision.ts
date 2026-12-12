import { DatabaseSync } from 'node:sqlite';
import { smtpMailer } from './mailer';
import type { Mailer, OutgoingAttachment, OutgoingEmail } from './mailer';
import { ContactStore } from './contactStore';
import { ensureMpaIntakeSchema, extractAddress } from './mpaIntake';
import { findGrantIdByDocumentNumber, mailTargets, parseAssignedEmails, readMpaRoutingSettings, uniqueEmails } from './mpaRouting';
import type { MpaRoutingSettings } from './mpaRouting';

// ST-017 (FR-MPA-08, BR-MPA-28, N-04): a decision on a payment request is saved and, for Approve and Reject, emailed
// to PMS: To = the PMS requester (original sender), CC = all owners. Cancel sends no email to PMS.

export type MpaDecisionAction = 'Approve' | 'Reject' | 'Cancel';

// Status stored for each decision (Approve -> Approved, Reject -> Rejected, Cancel -> Cancelled).
const DECISION_STATUS: Record<MpaDecisionAction, string> = {
  Approve: 'Approved',
  Reject: 'Rejected',
  Cancel: 'Cancelled',
};

// ST-017 AC1: decision source stored with every decision made in PAM.
export const DECISION_SOURCE_IN_APP = 'In App';

// Request ID of a payment request (PA-NNNNNNNN-YYYYMMDD, BR-MPA-66).
const REQUEST_ID_PATTERN = /^PA-\d{8}-\d{8}$/;

// The signed-in user who decides. The caller takes it from the authenticated request, never from the request body.
export interface MpaDecisionActor {
  name: string;
  email: string;
}

// ST-017 AC1: the grant's PMS amounts at the moment of the decision. Empty when the grant holds no value.
export interface PmsGrantAmounts {
  authorized: string;
  charged: string;
  disbursed: string;
  expired: string;
}

export interface MpaDecisionOutcome {
  status: string;
  // To and CC addresses of the decision email; both empty for Cancel.
  recipients: string[];
  cc: string[];
}

// Emails logged on the Emails tab with this template type (N-04 Decision to PMS).
const DECISION_TEMPLATE_TYPE = 'Payment Request Decision';

interface DecisionRequestRow {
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
  mail: { from: { name: string; email: string }; to: string[]; cc: string[]; subject: string; text: string };
}

interface OutboxEntry {
  id: number;
  payload: string;
  state: string;
}

// The request is found by its Request ID (REQUEST_REF); the caller has already checked that the actor may see it.
function loadDecisionRequest(db: DatabaseSync, requestRef: string): DecisionRequestRow {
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

// ST-017 AC1: PMS amounts of the grant that the request's document number belongs to. The amount columns are read
// only when the grant record holds them; otherwise the value is empty (no amount source is defined in this repository).
const PMS_AMOUNT_COLUMNS: [keyof PmsGrantAmounts, string][] = [
  ['authorized', 'pms_authorized_amount'],
  ['charged', 'pms_charged_amount'],
  ['disbursed', 'pms_disbursed_amount'],
  ['expired', 'pms_expired_amount'],
];

function readGrantPmsAmounts(db: DatabaseSync, documentNumber: string): PmsGrantAmounts {
  const empty: PmsGrantAmounts = { authorized: '', charged: '', disbursed: '', expired: '' };
  const grantId = findGrantIdByDocumentNumber(db, documentNumber);
  if (grantId === null) return empty;
  // Column names are fixed constants above, never input.
  const present = new Set(
    (db.prepare('PRAGMA table_info(grant_record)').all() as unknown as { name: string }[]).map((c) => c.name)
  );
  const selects = PMS_AMOUNT_COLUMNS.map(([key, column]) =>
    present.has(column) ? `COALESCE(CAST(${column} AS TEXT), '') AS ${key}` : `'' AS ${key}`
  );
  const row = db
    .prepare(`SELECT ${selects.join(', ')} FROM grant_record WHERE id = ?`)
    .get(grantId) as unknown as PmsGrantAmounts | undefined;
  return row ? { ...empty, ...row } : empty;
}

// N-04: "RE: [original subject]" to the PMS requester, owners in CC, body with the decision values and the original email.
// The caller chooses the recipients (test mode is applied there, AB#ST-026).
function buildDecisionEmail(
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
  };
}

// Outbox payload for a decision email: the log fields first (as ContactStore reads them), then the mail itself.
function decisionOutboxPayload(
  requestId: number,
  requestRef: string,
  email: OutgoingEmail,
  testMode: boolean,
  nowIso: string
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
      } catch {
        // The entry stays in the outbox for the next retry.
        failed += 1;
      }
    }
  } finally {
    store.close();
  }
  return failed;
}

// Records a decision (Approve, Reject or Cancel) on a payment request and emails PMS for Approve and Reject.
// The actor is the signed-in user; the request must be on one of the actor's grants (the same scope as the Payment
// Request Detail), otherwise it is reported as not found. The status, source, decision user and time, the grant's PMS
// amounts, the history event, the Archive decision values and the decision email (outbox row) are committed together,
// before anything is sent. The email is then sent and logged on the request's Emails tab; if sending fails it stays in
// the outbox and is retried. Cancel is recorded the same way but queues no email (BR-MPA-28, ST-017 AC2).
export async function recordPaymentRequestDecision(
  dbPath: string,
  requestRef: string,
  action: string,
  actor: MpaDecisionActor,
  env: Record<string, string | undefined> = process.env,
  mailer: Mailer = smtpMailer,
  now: Date = new Date()
): Promise<MpaDecisionOutcome> {
  if (typeof requestRef !== 'string' || !REQUEST_ID_PATTERN.test(requestRef)) throw new Error('Invalid payment request.');
  if (!Object.prototype.hasOwnProperty.call(DECISION_STATUS, action)) throw new Error('Invalid decision.');
  const decision = action as MpaDecisionAction;
  const user = String(actor.name).trim();
  const actorEmail = String(actor.email).trim();
  if (user === '' || user.length > 254 || actorEmail === '') throw new Error('Decision user is required.');
  const routingSettings = readMpaRoutingSettings(env);
  const status = DECISION_STATUS[decision];
  const nowIso = now.toISOString();
  const decisionDate = nowIso.slice(0, 10);

  // Opening the store creates the PAM email tables (outbox and log) when they are missing.
  const store = new ContactStore(dbPath);
  const db = new DatabaseSync(dbPath);
  let outboxId: number | undefined;
  let outcome: MpaDecisionOutcome = { status, recipients: [], cc: [] };
  try {
    // ST-017 (authorization): only a request on one of the actor's grants can be decided. Other requests are reported as
    // not found, so their existence is not revealed.
    const visible = store.listPaymentRequestQueue(actorEmail).some((r) => r.requestNumber === requestRef);
    if (!visible) throw new Error('Payment request not found.');
    ensureMpaIntakeSchema(db);
    const row = loadDecisionRequest(db, requestRef);
    const requestId = row.id;
    let email: OutgoingEmail | undefined;

    if (decision !== 'Cancel') {
      // ST-017 AC1 / N-04: the PMS requester is the original sender of the PMS email.
      const requester = extractAddress(row.fromAddress);
      if (requester === '') throw new Error('PMS requester address is missing.');
      // The email is refused before the status changes when the no-reply address is not configured.
      if (routingSettings.noReplyAddress === '') throw new Error('MPA no-reply address is not configured.');
      // ST-017 AC1 / N-04 / BR-MPA-28: To = the PMS requester, CC = every owner.
      // The real recipients are queued unchanged; the test-mode routing (AB#ST-026, criterion 1, FR-MPA-16) is applied
      // immediately before each send in sendOutboxEntry, so an older queued email never reaches real addresses.
      // mailTargets is still checked here so a decision is refused when test mode has no test list.
      const recipients = mailTargets([requester], routingSettings);
      // ST-017 AC1 (N-04): every owner is copied, even when an owner address is also the requester (To).
      const owners = uniqueEmails(parseAssignedEmails(row.assigned));
      email = buildDecisionEmail(
        requestRef,
        (row.documentNumber ?? '').trim(),
        status,
        user,
        decisionDate,
        row,
        uniqueEmails([requester]),
        owners,
        routingSettings
      );
      // AB#ST-026, criterion 1: the outcome shows what this decision sends now (no owner copies in test mode).
      outcome = { status, recipients, cc: routingSettings.testMode ? [] : owners };
    }

    // ST-017 AC1 / BR-MPA-28: the decision is stored with its source, user, time and PMS amounts, and its history event.
    // The decision email is queued in the same transaction, so a saved decision always has its email in the outbox.
    let outboxRowId: number | undefined;
    db.exec('BEGIN');
    try {
      const previous = (db.prepare('SELECT COALESCE(STATUS, \'\') AS status FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?').get(requestId) as unknown as { status: string } | undefined)?.status ?? '';
      const amounts = readGrantPmsAmounts(db, (row.documentNumber ?? '').trim());
      db.prepare(
        `UPDATE PAM_WF_PAYMENT_REQUEST
         SET STATUS = ?, DECISION_SOURCE = ?, DECISION_USER = ?, DECISION_AT = ?,
             PMS_AUTHORIZED_AMOUNT = ?, PMS_CHARGED_AMOUNT = ?, PMS_DISBURSED_AMOUNT = ?, PMS_EXPIRED_AMOUNT = ?
         WHERE ID = ?`
      ).run(status, DECISION_SOURCE_IN_APP, user, nowIso, amounts.authorized, amounts.charged, amounts.disbursed, amounts.expired, requestId);
      // Archive (ST-010): the decision, its user and time are shown on the grant-level request rows of the Request ID.
      db.prepare('UPDATE payment_request SET decision = ?, decision_by = ?, decision_on = ? WHERE request_number = ?').run(
        status,
        user,
        nowIso,
        requestRef
      );
      db.prepare(
        'INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR, FIELD, OLD_VALUE, NEW_VALUE) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(requestId, 'Request Changed', nowIso, user, 'Status', previous, status);
      if (email) {
        const queued = db
          .prepare("INSERT INTO pam_email_outbox (payload, state, created_at) VALUES (?, 'pending', ?)")
          .run(JSON.stringify(decisionOutboxPayload(requestId, requestRef, email, routingSettings.testMode, nowIso)), nowIso);
        outboxRowId = Number(queued.lastInsertRowid);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    outboxId = outboxRowId;
  } finally {
    db.close();
    store.close();
  }

  // Cancel: no email to PMS (BR-MPA-28, ST-017 AC2).
  if (outboxId === undefined) return outcome;

  // ST-017 AC1: send the decision email now (and retry any earlier ones). Logging happens after each send.
  await retryPendingDecisionEmails(dbPath, mailer, env);
  const check = new DatabaseSync(dbPath);
  let stillPending = false;
  try {
    stillPending = check.prepare('SELECT 1 AS x FROM pam_email_outbox WHERE id = ?').get(outboxId) !== undefined;
  } finally {
    check.close();
  }
  if (stillPending) {
    throw new Error('The decision was saved, but the email to PMS could not be sent. It will be retried.');
  }
  return outcome;
}
