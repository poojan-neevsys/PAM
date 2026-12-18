import { DatabaseSync } from 'node:sqlite';
import { smtpMailer } from './mailer';
import type { Mailer, OutgoingAttachment, OutgoingEmail } from './mailer';
import { ContactStore } from './contactStore';
import {
  ensureMpaIntakeSchema,
  extractAddress,
  htmlBodyToText,
  parseMpaIntakeMessage,
  parseMpaRequestDetails,
  readMpaIntakeSettings,
  recordPaymentRequestReply,
  rerouteMpaPaymentRequest,
  senderDomain,
  storeRequestDetails,
  storeRequestedAmount,
  withRequestChanges,
} from './mpaIntake';
import {
  DECISION_KEY_LABEL,
  mailTargets,
  parseAssignedEmails,
  readMpaRoutingSettings,
  uniqueEmails,
} from './mpaRouting';
import type { MpaRoutingSettings } from './mpaRouting';
import {
  assertStoredRequestStatus,
  isDecidedRequest,
  isReturnOfFundsRequestReason,
  RETURN_OF_FUNDS_OPTIONS,
  validateRejectReason,
  RETURN_OF_FUNDS_REMAINING_STEPS,
  RETURN_OF_FUNDS_REOPEN_OPTION,
  validateUpdateRequestValues,
  VALUE_REQUIRED_MESSAGE,
} from './paymentRequestAlerts';
import type { UpdateRequestValues } from './paymentRequestAlerts';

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
// AB#ST-030, criterion 2 (BR-MPA-29): decision source for a decision made from an email reply. Stored only; not shown on screen.
export const DECISION_SOURCE_EMAIL = 'Email';
const DECISION_SOURCES: readonly string[] = [DECISION_SOURCE_IN_APP, DECISION_SOURCE_EMAIL];

// Request ID of a payment request (PA-NNNNNNNN-YYYYMMDD, BR-MPA-66).
const REQUEST_ID_PATTERN = /^PA-\d{8}-\d{8}$/;

// ST-028 (PERM-17 to PERM-19), criteria 1-4: the request actions and the request state they need. The server checks
// both the group (FEATURE_MPA, in server.ts) and this state for every action, so a hidden button is not the only guard.
export type RequestActionName =
  | 'Approve'
  | 'Reject'
  | 'Confirm Return of Funds'
  | 'Update Request'
  | 'Update Routing'
  | 'Cancel';

export interface RequestActionFacts {
  // Stored STATUS (PAM_WF_PAYMENT_REQUEST.STATUS).
  status: string;
  // Recorded decision (the decided status of PAM_WF_PAYMENT_REQUEST); non-empty when the request is decided.
  decision: string;
  requestReason: string;
  requestedAmount: string;
  // DUE_AT of the request; an unparseable value means no due time is known (the request is not overdue).
  dueAt: string;
  nowMs: number;
}

// A decided request is Approved, Rejected, Cancelled or Return of Funds (AB#ST-029, criterion 3, BR-MPA-05).
// Decided requests are read-only: every request action is refused (requestActionAllowed).
const DECIDED_STATUSES = ['approved', 'rejected', 'cancelled', 'return of funds'];

export function isRequestDecided(f: RequestActionFacts): boolean {
  return f.decision.trim() !== '' || DECIDED_STATUSES.includes(f.status.trim().toLowerCase());
}

// Overdue (BR-MPA-03): the request is past its due time. Same rule as requestActions in PaymentRequestDetail.tsx.
export function isRequestOverdue(f: RequestActionFacts): boolean {
  const dueMs = Date.parse(f.dueAt);
  return !Number.isNaN(dueMs) && f.nowMs > dueMs;
}

// PERM-17 to PERM-19, criteria 1-3. Returns true only when the action is allowed for the request state:
// - Approve, Reject, Confirm Return of Funds: not overdue, not decided, reason and amount set.
// - Update Request, Update Routing: not overdue, not decided.
// - Cancel: not decided (also allowed when overdue).
export function requestActionAllowed(action: RequestActionName, f: RequestActionFacts): boolean {
  if (isRequestDecided(f)) return false;
  if (action === 'Cancel') return true;
  if (isRequestOverdue(f)) return false;
  if (action === 'Update Request' || action === 'Update Routing') return true;
  return f.requestReason.trim() !== '' && f.requestedAmount.trim() !== '';
}

// Reads the state the request action rules need. Runs inside the caller's transaction.
function readRequestActionFacts(db: DatabaseSync, requestId: number, decision: string, nowMs: number): RequestActionFacts {
  const row = db
    .prepare(
      `SELECT COALESCE(STATUS, '') AS status, COALESCE(REQUEST_REASON, '') AS requestReason,
              COALESCE(REQUESTED_AMOUNT, '') AS requestedAmount, COALESCE(DUE_AT, '') AS dueAt
       FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?`
    )
    .get(requestId) as unknown as { status: string; requestReason: string; requestedAmount: string; dueAt: string } | undefined;
  if (!row) throw new Error('Payment request not found.');
  return { ...row, decision, nowMs };
}

// AB#ST-016, criterion 1 (VAL-01, VAL-02, BR-MPA-22): Approve is refused unless the stored Request Reason and Requested
// Amount pass the shared Update Request validation (reason in the list, amount a number of 0 or more). Checked here, on
// the server, before any email is prepared and again inside the decision transaction, so a POST to the decision route
// cannot approve a request with an invalid value.
function assertApproveValues(db: DatabaseSync, requestId: number): void {
  const row = db
    .prepare(
      "SELECT COALESCE(REQUEST_REASON, '') AS requestReason, COALESCE(REQUESTED_AMOUNT, '') AS requestedAmount FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?"
    )
    .get(requestId) as unknown as { requestReason: string; requestedAmount: string } | undefined;
  if (!row) throw new Error('Payment request not found.');
  const { errors } = validateUpdateRequestValues({
    requestReason: row.requestReason,
    otherDetail: '',
    requestedAmount: row.requestedAmount,
  });
  if (errors.requestReason !== undefined || errors.requestedAmount !== undefined) throw new Error('A value is required.');
}

// AB#ST-022, criterion 2 (AC4, BR-MPA-32): a SQLite lock conflict (busy or locked, including a failed read-to-write
// upgrade of a transaction). A parallel decision can cause it, so the caller re-reads the request state before it decides.
export function isSqliteLockConflict(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const e = err as { errcode?: unknown; message?: unknown };
  // SQLITE_BUSY (5) and SQLITE_LOCKED (6), also when given as extended result codes (low byte).
  if (typeof e.errcode === 'number' && [5, 6].includes(e.errcode & 0xff)) return true;
  return typeof e.message === 'string' && /database (table )?is locked|SQLITE_BUSY|SQLITE_LOCKED/i.test(e.message);
}

// AB#ST-022, criterion 2: true when the stored status of the request is a decided status. Used after a lock conflict.
// A read that hits a lock too is not treated as decided, so the original error is reported.
function isRequestStatusDecidedOn(db: DatabaseSync, requestId: number): boolean {
  try {
    const row = db
      .prepare("SELECT COALESCE(STATUS, '') AS status FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?")
      .get(requestId) as unknown as { status: string } | undefined;
    return row !== undefined && isDecidedRequest({ status: row.status, decision: '' });
  } catch (err) {
    if (isSqliteLockConflict(err)) return false;
    throw err;
  }
}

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
  // AB#ST-030, criterion 2 (BR-MPA-29): the source stored with the decision ("In App" or "Email"). Stored only; the
  // screens do not display it.
  source: string;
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
function storeDecisionSnapshot(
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
     SET STATUS = ?, DECISION_SOURCE = ?, DECISION_USER = ?, DECISION_AT = ?, DECISION_NOTE = ?,
         PMS_AUTHORIZED_AMOUNT = ?, PMS_CHARGED_AMOUNT = ?, PMS_DISBURSED_AMOUNT = ?, PMS_EXPIRED_AMOUNT = ?
     WHERE ID = ?`
  ).run(status, source, user, nowIso, note, amounts.authorized, amounts.charged, amounts.disbursed, amounts.expired, requestId);
}

// AB#PAM-11, criterion 5: the decision note (Approve, Reject, Confirm Return of Funds) is optional. Its limit is the length of
// the documented decision text column, PAM_WF_PAYMENT_REQUEST.DECISION_DETAIL varchar(255) (data-dictionary.md; 09-data-mapping.md,
// "Decision reason"), so a note of up to 255 characters is saved in full.
export const DECISION_NOTE_MAX_LENGTH = 255;
export function isDecisionNoteTooLong(note: string): boolean {
  return note.length > DECISION_NOTE_MAX_LENGTH;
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
    // AB#ST-060, criterion 1: MPA email (test mode from pam.mpa.testMode).
    emailType: 'mpa',
  };
}

// Outbox payload for a decision email: the log fields first (as ContactStore reads them), then the mail itself.
function decisionOutboxPayload(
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

// AB#PAM-11, criterion 5: the decision note in a request body (decisionNote), trimmed; '' when none. A note of the wrong type or
// longer than DECISION_NOTE_MAX_LENGTH is refused, so nothing is stored.
function parseDecisionNote(raw: unknown): string {
  const value = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).decisionNote : undefined;
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new Error('Invalid decision note.');
  const note = value.trim();
  if (isDecisionNoteTooLong(note)) throw new Error('Invalid decision note.');
  return note;
}

// AB#ST-020, criteria 2-7 (FR-MPA-11, BR-MPA-24, BR-MPA-25): the Response to Request must be one of the two options,
// with their exact wording. Anything else (including no choice) is refused.
function parseReturnOfFundsResponse(raw: unknown): string {
  const value = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).responseToRequest : undefined;
  if (typeof value !== 'string' || !RETURN_OF_FUNDS_OPTIONS.includes(value)) throw new Error('A value is required.');
  return value;
}

// AB#ST-020, criterion 7 (BAN-08): the response stored with the Return of Funds (History event "Response to Request").
// Returns '' when no response is stored for the request.
export function readReturnOfFundsResponse(dbPath: string, requestRef: string): string {
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    const row = db
      .prepare(
        `SELECT h.NEW_VALUE AS response
         FROM PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY h
         JOIN PAM_WF_PAYMENT_REQUEST r ON r.ID = h.REQUEST_ID
         WHERE r.REQUEST_REF = ? AND h.FIELD = 'Response to Request'
         ORDER BY h.ID DESC
         LIMIT 1`
      )
      .get(requestRef) as unknown as { response: string } | undefined;
    return row?.response ?? '';
  } finally {
    db.close();
  }
}

// AB#ST-018, criterion 4 (BAN-06, BR-MPA-23): the reason stored with the rejection (History event "Reason", written by
// recordPaymentRequestDecision). Returns '' when no reason is stored for the request.
export function readRequestRejectionReason(dbPath: string, requestRef: string): string {
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    const row = db
      .prepare(
        `SELECT h.NEW_VALUE AS reason
         FROM PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY h
         JOIN PAM_WF_PAYMENT_REQUEST r ON r.ID = h.REQUEST_ID
         WHERE r.REQUEST_REF = ? AND h.FIELD = 'Reason'
         ORDER BY h.ID DESC
         LIMIT 1`
      )
      .get(requestRef) as unknown as { reason: string } | undefined;
    return row?.reason ?? '';
  } finally {
    db.close();
  }
}

// AB#ST-065, criterion 6 (AC6): a decision made in PAM on a request that is already decided. The error keeps the message
// "Action not allowed." (other callers match on it) and carries alreadySubmitted, so the in-app routes can show
// "A Decision Has Already Been Submitted" to the user.
function alreadySubmittedError(): Error {
  return Object.assign(new Error('Action not allowed.'), { alreadySubmitted: true });
}

// AB#ST-065, criterion 6: true when the error is the already-submitted refusal of alreadySubmittedError.
export function isAlreadySubmittedError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { alreadySubmitted?: unknown }).alreadySubmitted === true;
}

// AB#ST-016, criterion 3 (BAN-05): the user and time stored with the decision, read for the Approved banner. Empty
// strings when no decision is stored for the request.
export function readRequestDecisionStamp(dbPath: string, requestRef: string): { user: string; at: string } {
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    const row = db
      .prepare(
        "SELECT COALESCE(DECISION_USER, '') AS user, COALESCE(DECISION_AT, '') AS at FROM PAM_WF_PAYMENT_REQUEST WHERE REQUEST_REF = ? ORDER BY ID LIMIT 1"
      )
      .get(requestRef) as unknown as { user: string; at: string } | undefined;
    return row ? { user: row.user, at: row.at } : { user: '', at: '' };
  } finally {
    db.close();
  }
}

// AB#ST-020, criterion 6 (N-04b, BR-MPA-26): the Return of Funds email to PMS. To = the PMS requester, CC = every owner.
// The body carries the chosen option's exact wording and, for reopen only, the GrantSolutions steps that remain.
function buildReturnOfFundsEmail(
  requestRef: string,
  documentNumber: string,
  response: string,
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
  const reopen = response === RETURN_OF_FUNDS_REOPEN_OPTION;
  const text = [
    'Hello,',
    '',
    `A Return of Funds decision has been made on your Request ${requestRef}.`,
    response,
    `Document #: ${documentNumber}`,
    `Decision User: ${decisionUser}`,
    `Decision Date: ${decisionDate}`,
    '',
    ...(reopen
      ? ['Remaining steps:', ...RETURN_OF_FUNDS_REMAINING_STEPS.map((step, i) => `${i + 1}. ${step}`), '']
      : []),
    'Thank you!',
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

// AB#ST-020, criterion 6: builds the Return of Funds email before any write, so a refused email changes nothing.
function prepareReturnOfFundsEmail(
  dbPath: string,
  requestRef: string,
  response: string,
  decisionUser: string,
  nowIso: string,
  env: Record<string, string | undefined>
): { email: OutgoingEmail; testMode: boolean } {
  const settings = readMpaRoutingSettings(env);
  const db = new DatabaseSync(dbPath);
  let row: DecisionRequestRow | undefined;
  try {
    ensureMpaIntakeSchema(db);
    row = loadDecisionRequest(db, requestRef);
  } finally {
    db.close();
  }
  if (!row) throw new Error('Payment request not found.');
  // The same checks as a decision email (N-04): a requester address and the no-reply address are required.
  const requester = extractAddress(row.fromAddress);
  if (requester === '') throw new Error('PMS requester address is missing.');
  if (settings.noReplyAddress === '') throw new Error('MPA no-reply address is not configured.');
  // Refused when test mode has no test list; the real recipients are queued and routed at send time (AB#ST-026).
  mailTargets([requester], settings);
  const owners = uniqueEmails(parseAssignedEmails(row.assigned));
  const email = buildReturnOfFundsEmail(
    requestRef,
    (row.documentNumber ?? '').trim(),
    response,
    decisionUser,
    nowIso.slice(0, 10),
    row,
    uniqueEmails([requester]),
    owners,
    settings
  );
  return { email, testMode: settings.testMode };
}

// AB#ST-029, criterion 3 (BR-MPA-05, PF-08): Confirm Return of Funds is a terminal decision. In one transaction (the
// caller's) it stores the status Return of Funds with its source, user, time and the grant's PMS amounts, writes the
// Archive decision values on the grant-level request rows, and records the status change and the chosen response in
// the request history. The PMS email is queued by the caller in the same transaction (AB#ST-020, criterion 6).
function recordReturnOfFunds(
  db: DatabaseSync,
  requestId: number,
  requestRef: string,
  user: string,
  nowIso: string,
  source: string,
  response: string,
  // AB#PAM-11, criterion 5: the decision note entered with Confirm Return of Funds ('' when none).
  note: string = ''
): void {
  const status = assertStoredRequestStatus('Return of Funds');
  const previous = db
    .prepare(
      "SELECT COALESCE(STATUS, '') AS status, COALESCE(ROUTED_DOCUMENT_NUMBER, '') AS documentNumber FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?"
    )
    .get(requestId) as unknown as { status: string; documentNumber: string } | undefined;
  if (!previous) throw new Error('Payment request not found.');
  // AB#ST-030, criteria 1-2: decision snapshot (PMS totals) and source, written in the same transaction.
  // AB#ST-029, criterion 1: the decision, its user and time are stored on PAM_WF_PAYMENT_REQUEST by storeDecisionSnapshot.
  storeDecisionSnapshot(db, requestId, status, source, user, nowIso, previous.documentNumber, note);
  db.prepare(
    'INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR, FIELD, OLD_VALUE, NEW_VALUE) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(requestId, 'Request Changed', nowIso, user, 'Status', previous.status, status);
  // AB#ST-020, criterion 7: the chosen Response to Request, read back for the Return of Funds banner.
  db.prepare(
    'INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR, FIELD, OLD_VALUE, NEW_VALUE) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(requestId, 'Action Taken', nowIso, user, 'Response to Request', '', response);
  // AB#PAM-11, criterion 5: the decision note is shown in the request History tab (a history event with the note as its new value).
  if (note !== '') {
    db.prepare(
      'INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR, FIELD, OLD_VALUE, NEW_VALUE) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(requestId, 'Request Changed', nowIso, user, 'Decision Note', '', note);
  }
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
  now: Date = new Date(),
  source: string = DECISION_SOURCE_IN_APP,
  reason: string = ''
): Promise<MpaDecisionOutcome> {
  // AB#ST-030, criterion 2 (BR-MPA-29): the source is "In App" for decisions made in PAM, "Email" for email replies.
  if (!DECISION_SOURCES.includes(source)) throw new Error('Invalid decision source.');
  if (typeof requestRef !== 'string' || !REQUEST_ID_PATTERN.test(requestRef)) throw new Error('Invalid payment request.');
  if (!Object.prototype.hasOwnProperty.call(DECISION_STATUS, action)) throw new Error('Invalid decision.');
  const decision = action as MpaDecisionAction;
  // AB#ST-018, criterion 2 (BR-MPA-23, VAL-04): an in-app Reject needs a Reason for Rejection of 8 to 255 characters. It is
  // checked here, before any read or write. An email reply uses the fixed reason "Decision via email" instead.
  const rejectionReason = reason.trim();
  if (decision === 'Reject' && source === DECISION_SOURCE_IN_APP && validateRejectReason(rejectionReason) !== undefined) {
    throw new Error('Invalid rejection reason.');
  }
  // AB#PAM-11, criterion 5: the decision note entered with Approve (or the reason of a Reject or Cancel) is at most 255 characters.
  if (isDecisionNoteTooLong(rejectionReason)) throw new Error('Invalid decision note.');
  const user = String(actor.name).trim();
  const actorEmail = String(actor.email).trim();
  if (user === '' || user.length > 254 || actorEmail === '') throw new Error('Decision user is required.');
  const routingSettings = readMpaRoutingSettings(env);
  // AB#ST-029, criterion 1: the decision status is one of the stored statuses.
  const status = assertStoredRequestStatus(DECISION_STATUS[decision]);
  const nowIso = now.toISOString();
  const decisionDate = nowIso.slice(0, 10);

  // Opening the store creates the PAM email tables (outbox and log) when they are missing.
  const store = new ContactStore(dbPath);
  const db = new DatabaseSync(dbPath);
  let outboxId: number | undefined;
  let outcome: MpaDecisionOutcome = { status, source, recipients: [], cc: [] };
  try {
    // ST-017 (authorization): only a request on one of the actor's grants can be decided. Other requests are reported as
    // not found, so their existence is not revealed.
    const visibleRow = store.listPaymentRequestQueue(actorEmail).find((r) => r.requestNumber === requestRef);
    if (!visibleRow) throw new Error('Payment request not found.');
    ensureMpaIntakeSchema(db);
    const row = loadDecisionRequest(db, requestRef);
    const requestId = row.id;
    let email: OutgoingEmail | undefined;
    // ST-028 AC1-AC4 (PERM-17 to PERM-19): the request state is refused before any email is prepared, so a refused
    // decision is always reported as not allowed (the same check runs again inside the transaction below).
    const precheckFacts = readRequestActionFacts(db, requestId, visibleRow.decision, now.getTime());
    if (!requestActionAllowed(decision, precheckFacts)) {
      // AB#ST-022, criterion 2 (AC4, BR-MPA-32): a later decision made in PAM on a decided request gets N-05.
      // AB#ST-065, criterion 6: the in-app caller is also told "already submitted" (alreadySubmittedError).
      if (isRequestDecided(precheckFacts)) {
        await notifyAlreadySubmitted(requestRef, actorEmail, env, mailer, source);
        throw alreadySubmittedError();
      }
      throw new Error('Action not allowed.');
    }
    // AB#ST-016, criterion 1 (BR-MPA-22): an Approve with an invalid stored value is refused before any email is prepared.
    if (decision === 'Approve') assertApproveValues(db, requestId);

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
      outcome = { status, source, recipients, cc: routingSettings.testMode ? [] : owners };
    }

    // ST-017 AC1 / BR-MPA-28: the decision is stored with its source, user, time and PMS amounts, and its history event.
    // The decision email is queued in the same transaction, so a saved decision always has its email in the outbox.
    let outboxRowId: number | undefined;
    let decidedMeanwhile = false;
    // AB#ST-022, criterion 2 (AC4): after a lock conflict (busy, or a failed read-to-write upgrade) the request is re-read.
    // When a parallel decision has decided it, the sender of this decision gets N-05 (in PAM) and nothing is written.
    const answerIfDecidedMeanwhile = async (err: unknown): Promise<void> => {
      if (isSqliteLockConflict(err) && isRequestStatusDecidedOn(db, requestId)) decidedMeanwhile = true;
      if (decidedMeanwhile) await notifyAlreadySubmitted(requestRef, actorEmail, env, mailer, source);
    };
    try {
      db.exec('BEGIN');
    } catch (err) {
      await answerIfDecidedMeanwhile(err);
      if (decidedMeanwhile) throw alreadySubmittedError();
      throw err;
    }
    try {
      // ST-028 (PERM-17 to PERM-19), criteria 1-4: the state is checked on the server inside the transaction, before any
      // write. A refused action changes nothing and is rolled back.
      const facts = readRequestActionFacts(db, requestId, visibleRow.decision, now.getTime());
      if (!requestActionAllowed(decision, facts)) {
        decidedMeanwhile = isRequestDecided(facts);
        throw decidedMeanwhile ? alreadySubmittedError() : new Error('Action not allowed.');
      }
      // AB#ST-016, criterion 1 (BR-MPA-22): checked again inside the transaction, before any write.
      if (decision === 'Approve') assertApproveValues(db, requestId);
      const previous = (db.prepare('SELECT COALESCE(STATUS, \'\') AS status FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?').get(requestId) as unknown as { status: string } | undefined)?.status ?? '';
      // AB#ST-030, criteria 1-2: decision snapshot (PMS totals) and source, written in the same transaction.
      // AB#ST-029, criterion 1: the decision, its user and time are stored on PAM_WF_PAYMENT_REQUEST (one table for the queue,
      // Home, Detail and decision).
      // AB#PAM-11, criterion 5: the decision note is saved with the decision (the same text as the Reason for a Reject or Cancel).
      storeDecisionSnapshot(db, requestId, status, source, user, nowIso, row.documentNumber ?? '', rejectionReason);
      db.prepare(
        'INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR, FIELD, OLD_VALUE, NEW_VALUE) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(requestId, 'Request Changed', nowIso, user, 'Status', previous, status);
      // AB#ST-022, criterion 3 (AC5): a rejection made by email records the reason "Decision via email".
      // AB#ST-018, criterion 4 (BR-MPA-23): an in-app rejection records its Reason for Rejection the same way (banner and history).
      // AB#ST-019, criterion 3 (BR-MPA-23, BAN-07): an in-app cancellation records its Reason for Cancellation the same way;
      // a cancellation made by email records "Decision via email". A Cancel without a reason (no reason given to this
      // function) writes no Reason event, as before.
      const recordsReason =
        decision === 'Reject' || (decision === 'Cancel' && (source === DECISION_SOURCE_EMAIL || rejectionReason !== ''));
      if (recordsReason) {
        db.prepare(
          'INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR, FIELD, OLD_VALUE, NEW_VALUE) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(
          requestId,
          'Request Changed',
          nowIso,
          user,
          'Reason',
          '',
          source === DECISION_SOURCE_EMAIL ? EMAIL_REJECTION_REASON : rejectionReason
        );
      }
      // AB#PAM-11, criterion 5: a decision note that is not already a Reason event (Approve) is shown in the History tab.
      if (!recordsReason && rejectionReason !== '') {
        db.prepare(
          'INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR, FIELD, OLD_VALUE, NEW_VALUE) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(requestId, 'Request Changed', nowIso, user, 'Decision Note', '', rejectionReason);
      }
      if (email) {
        const queued = db
          .prepare("INSERT INTO pam_email_outbox (payload, state, created_at) VALUES (?, 'pending', ?)")
          .run(JSON.stringify(decisionOutboxPayload(requestId, requestRef, email, routingSettings.testMode, nowIso, user)), nowIso);
        outboxRowId = Number(queued.lastInsertRowid);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      // AB#ST-022, criterion 2 (AC4): the request was decided by a parallel decision after the pre-check.
      await answerIfDecidedMeanwhile(err);
      if (decidedMeanwhile) throw alreadySubmittedError();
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
  let stillPending = true;
  try {
    stillPending = check.prepare('SELECT 1 AS x FROM pam_email_outbox WHERE id = ?').get(outboxId) !== undefined;
  } catch (err) {
    // The decision is already committed, so a lock conflict here must not look like a refused decision. Its email
    // state is unknown; it is reported as pending and the outbox retries it.
    if (!isSqliteLockConflict(err)) throw err;
  } finally {
    check.close();
  }
  if (stillPending) {
    throw new Error('The decision was saved, but the email to PMS could not be sent. It will be retried.');
  }
  return outcome;
}

// AB#ST-030, criterion 2 (BR-MPA-29): a decision made from an email reply is stored with source "Email". The same
// checks, transaction and decision email as a decision made in PAM apply. Not shown on screen.
// Records a decision that came in as an email reply. Called by processMpaDecisionEmail after the sender, intake and key
// checks have passed.
export async function recordEmailReplyDecision(
  dbPath: string,
  requestRef: string,
  action: string,
  actor: MpaDecisionActor,
  env: Record<string, string | undefined> = process.env,
  mailer: Mailer = smtpMailer,
  now: Date = new Date()
): Promise<MpaDecisionOutcome> {
  return recordPaymentRequestDecision(dbPath, requestRef, action, actor, env, mailer, now, DECISION_SOURCE_EMAIL);
}

// AB#ST-022, criteria 1-6 (FR-MPA-13, PF-03, BR-MPA-32, BR-MPA-33, N-02, N-05): processing of a decision email reply.
// Decision words, Request ID and Decision Key are read from the email (BR-MPA-33). The reply is accepted only when the
// intake switch is on, the sender domain is allowed and the Decision Key matches the request; anything else is ignored
// and changes nothing. The first valid decision wins: a later one gets the "A Decision Has Already Been Submitted"
// email (N-05) and changes nothing.
export const EMAIL_REJECTION_REASON = 'Decision via email';
export const DECISION_ALREADY_SUBMITTED_SUBJECT = 'A Decision Has Already Been Submitted';

// BR-MPA-33: the Decision Key label in the body (DECISION_KEY_LABEL, mpaRouting.ts); the key is the 36 characters after it.
const DECISION_KEY_LENGTH = 36;
const PAYMENT_REQUEST_LABEL = 'Payment Request';

export interface ParsedDecisionEmail {
  action: MpaDecisionAction;
  // Request ID found after "Payment Request" in the subject; '' when none is found.
  requestRef: string;
  // The 36 characters after the Decision Key label; '' when the label is missing.
  decisionKey: string;
}

// AB#ST-022, criterion 2 (BR-MPA-33): decision = Approved if the subject contains "Approved", else Rejected if it contains
// "Rejected", else Cancelled. The Request ID is read from the subject after "Payment Request".
export function parseDecisionEmail(subject: string, body: string): ParsedDecisionEmail {
  const action: MpaDecisionAction = subject.includes('Approved')
    ? 'Approve'
    : subject.includes('Rejected')
      ? 'Reject'
      : 'Cancel';
  const labelAt = subject.indexOf(PAYMENT_REQUEST_LABEL);
  const afterLabel = labelAt < 0 ? '' : subject.slice(labelAt + PAYMENT_REQUEST_LABEL.length);
  const idMatch = afterLabel.match(/PA-\d{8}-\d{8}/);
  const keyAt = body.indexOf(DECISION_KEY_LABEL);
  const decisionKey =
    keyAt < 0 ? '' : body.slice(keyAt + DECISION_KEY_LABEL.length, keyAt + DECISION_KEY_LABEL.length + DECISION_KEY_LENGTH);
  return { action, requestRef: idMatch ? idMatch[0] : '', decisionKey };
}

// AB#PAM-10, criterion 3: why a decision email was ignored (refused). Set only when outcome is 'ignored'.
export type DecisionRefusalReason =
  | 'intake-off'
  | 'sender-domain-not-allowed'
  | 'no-request-id'
  | 'unknown-request'
  | 'decision-key-mismatch'
  | 'request-not-visible'
  | 'action-not-allowed'
  | 'value-required';

export interface DecisionEmailResult {
  // decided: the decision was recorded; already-submitted: N-05 was sent; ignored: nothing changed.
  outcome: 'decided' | 'already-submitted' | 'ignored';
  paymentRequestId: string | null;
  action: MpaDecisionAction | null;
  refusal?: DecisionRefusalReason;
}

// AB#ST-022, criterion 2 (N-05): "A Decision Has Already Been Submitted", sent to the sender of the second decision.
// Built before any write, so a missing setting changes nothing. The test-mode routing (AB#ST-026) is applied here.
function buildAlreadySubmittedEmail(requestRef: string, sender: string, env: Record<string, string | undefined>): OutgoingEmail {
  const settings = readMpaRoutingSettings(env);
  if (settings.noReplyAddress === '') throw new Error('MPA no-reply address is not configured.');
  if (settings.supportMailbox === '') throw new Error('PAM support mailbox is not configured.');
  const text = [
    'Hello,',
    '',
    `A decision has already been submitted for ${requestRef}.`,
    'Please note that only the first valid decision will be recorded, and any additional submissions have been disregarded.',
    `If you have any questions, please contact ${settings.supportMailbox}.`,
    '',
    'Thank you,',
    'PAM Support Team',
  ].join('\n');
  return {
    from: { name: 'No Reply', email: settings.noReplyAddress },
    to: mailTargets([sender], settings),
    cc: [],
    bcc: [],
    subject: DECISION_ALREADY_SUBMITTED_SUBJECT,
    text,
    attachments: [],
    // AB#ST-060, criterion 1: MPA email (test mode from pam.mpa.testMode).
    emailType: 'mpa',
  };
}

// AB#ST-022, criterion 2 (AC4, N-05): sends "A Decision Has Already Been Submitted" to the person who made a decision in PAM
// on a request that is already decided. Email decisions are answered by processMpaDecisionEmail, so nothing is sent here
// for them (no duplicate).
async function notifyAlreadySubmitted(
  requestRef: string,
  actorEmail: string,
  env: Record<string, string | undefined>,
  mailer: Mailer,
  source: string
): Promise<void> {
  if (source !== DECISION_SOURCE_IN_APP) return;
  await mailer(buildAlreadySubmittedEmail(requestRef, actorEmail, env));
}

// True when the stored status of the request is a decided status (Approved, Rejected, Cancelled, Return of Funds).
function isStoredRequestDecided(dbPath: string, requestRef: string): boolean {
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    const row = db
      .prepare("SELECT COALESCE(STATUS, '') AS status FROM PAM_WF_PAYMENT_REQUEST WHERE REQUEST_REF = ? ORDER BY ID LIMIT 1")
      .get(requestRef) as unknown as { status: string } | undefined;
    return row !== undefined && isDecidedRequest({ status: row.status, decision: '' });
  } finally {
    db.close();
  }
}

// AB#ST-022, criteria 1-6 (FR-MPA-13, BR-MPA-32, BR-MPA-33): handles one decision email. Ignored emails (intake off, sender
// domain not allowed, no Request ID, unknown request, Decision Key mismatch, or a request the sender cannot decide) change
// nothing and send nothing. A valid decision on a decided request is stored as an email reply to the request and answered
// with N-05. Otherwise the decision is recorded with source "Email" through recordPaymentRequestDecision, which sends the
// decision email to PMS for Approve and Reject and sends nothing for Cancel.
export async function processMpaDecisionEmail(
  dbPath: string,
  raw: unknown,
  env: Record<string, string | undefined> = process.env,
  mailer: Mailer = smtpMailer,
  now: Date = new Date()
): Promise<DecisionEmailResult> {
  // AB#PAM-10, criterion 3: each ignored result carries the reason it was refused.
  const ignoredFor = (refusal: DecisionRefusalReason): DecisionEmailResult => ({
    outcome: 'ignored',
    paymentRequestId: null,
    action: null,
    refusal,
  });
  const email = parseMpaIntakeMessage(raw);
  // AB#ST-022, criterion 1 (BR-MPA-33): the intake switch and the allowed sender domain are checked before anything is read.
  const intake = readMpaIntakeSettings(env);
  if (!intake.processing) return ignoredFor('intake-off');
  const domain = senderDomain(email.from);
  if (domain === null || !intake.allowedSenderDomains.includes(domain)) return ignoredFor('sender-domain-not-allowed');

  const body = email.textBody.trim() !== '' ? email.textBody : htmlBodyToText(email.htmlBody);
  const parsed = parseDecisionEmail(email.subject, body);
  if (parsed.requestRef === '') return ignoredFor('no-request-id');
  const sender = extractAddress(email.from);

  // AB#ST-022, criteria 1-2: the Decision Key must match the request. A decided request gets N-05 (BR-MPA-32).
  let notice: OutgoingEmail | null = null;
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    const row = db
      .prepare(
        `SELECT ID AS id, COALESCE(DECISION_KEY, '') AS decisionKey, COALESCE(STATUS, '') AS status
         FROM PAM_WF_PAYMENT_REQUEST WHERE REQUEST_REF = ? ORDER BY ID LIMIT 1`
      )
      .get(parsed.requestRef) as unknown as { id: number; decisionKey: string; status: string } | undefined;
    if (!row) return ignoredFor('unknown-request');
    if (row.decisionKey === '' || parsed.decisionKey !== row.decisionKey) return ignoredFor('decision-key-mismatch');
    if (isDecidedRequest({ status: row.status, decision: '' })) {
      // N-05 is built before the reply is stored, so a missing setting changes nothing.
      notice = buildAlreadySubmittedEmail(parsed.requestRef, sender, env);
      // AB#ST-022, criterion 2 (AC4): the reply record is history only. A lock conflict here does not stop N-05, because
      // the request is already decided and the decision itself is not changed.
      try {
        db.exec('BEGIN');
        try {
          recordPaymentRequestReply(db, row.id, email, now);
          db.exec('COMMIT');
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      } catch (err) {
        if (!isSqliteLockConflict(err)) throw err;
      }
    }
  } finally {
    db.close();
  }
  if (notice) {
    await mailer(notice);
    return { outcome: 'already-submitted', paymentRequestId: parsed.requestRef, action: null };
  }

  // AB#ST-022, criterion 3 (AC5): source "Email". The same checks as a decision in PAM apply (state, transaction, email to PMS).
  try {
    await recordPaymentRequestDecision(
      dbPath,
      parsed.requestRef,
      parsed.action,
      { name: sender, email: sender },
      env,
      mailer,
      now,
      DECISION_SOURCE_EMAIL
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    const refusal: DecisionRefusalReason | undefined =
      message === 'Payment request not found.'
        ? 'request-not-visible'
        : message === 'Action not allowed.'
          ? 'action-not-allowed'
          : message === 'A value is required.'
            ? 'value-required'
            : undefined;
    // AB#ST-022, criterion 2 (AC4, BR-MPA-32): after a refusal or a lock conflict from a parallel decision, the stored
    // state is re-read. A decided request gets N-05 (nothing changes); other refusals are ignored.
    if (refusal !== undefined || isSqliteLockConflict(err)) {
      if (isStoredRequestDecided(dbPath, parsed.requestRef)) {
        await mailer(buildAlreadySubmittedEmail(parsed.requestRef, sender, env));
        return { outcome: 'already-submitted', paymentRequestId: parsed.requestRef, action: null };
      }
      if (refusal !== undefined) return ignoredFor(refusal);
    }
    throw err;
  }
  return { outcome: 'decided', paymentRequestId: parsed.requestRef, action: parsed.action };
}

// ST-028 (PERM-17, PERM-18), criteria 1-2: the request actions that are not decisions. Confirm Return of Funds is
// recorded in the request history; Update Request stores the amount and detail fields; Update Routing re-routes the
// request. Each one checks the request state on the server inside its transaction, before any write.
export type RequestUpdateAction = 'Confirm Return of Funds' | 'Update Request' | 'Update Routing';
const REQUEST_UPDATE_ACTIONS: readonly string[] = ['Confirm Return of Funds', 'Update Request', 'Update Routing'];

// The request must be on one of the actor's grants (the same scope as the Payment Request Detail). Returns its
// database ID and its recorded decision.
function findVisibleRequest(dbPath: string, requestRef: string, actorEmail: string): { id: number; decision: string } {
  const store = new ContactStore(dbPath);
  let visibleRow: { decision: string } | undefined;
  try {
    visibleRow = store.listPaymentRequestQueue(actorEmail).find((r) => r.requestNumber === requestRef);
  } finally {
    store.close();
  }
  if (!visibleRow) throw new Error('Payment request not found.');
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    return { id: loadDecisionRequest(db, requestRef).id, decision: visibleRow.decision };
  } finally {
    db.close();
  }
}

// AB#ST-028, PERM-17: true when the actor's email is one of the request's owners (ASSIGNED_EMAILS, semicolon list).
function isRequestOwner(db: DatabaseSync, requestId: number, actorEmail: string): boolean {
  const row = db
    .prepare("SELECT COALESCE(ASSIGNED_EMAILS, '') AS assigned FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?")
    .get(requestId) as unknown as { assigned: string } | undefined;
  if (!row) return false;
  const actor = actorEmail.trim().toLowerCase();
  return actor !== '' && parseAssignedEmails(row.assigned).some((owner) => owner.toLowerCase() === actor);
}

// AB#ST-019, criterion 1 (FR-MPA-10, owners only): true when the signed-in user is one of the request's owners. Used by the
// Confirm Cancellation pop-up route (GET and POST), so the owner rule is enforced on the server, not only in the UI.
export function isPaymentRequestOwner(dbPath: string, requestRef: string, actorEmail: string): boolean {
  if (typeof requestRef !== 'string' || !REQUEST_ID_PATTERN.test(requestRef)) return false;
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    const row = db
      .prepare('SELECT ID AS id FROM PAM_WF_PAYMENT_REQUEST WHERE REQUEST_REF = ? ORDER BY ID LIMIT 1')
      .get(requestRef) as unknown as { id: number } | undefined;
    return row !== undefined && isRequestOwner(db, row.id, actorEmail);
  } finally {
    db.close();
  }
}

// AB#ST-014, criterion 5: amounts are compared as numbers ("$", thousands commas and the stored form are ignored).
// A stored empty amount is never the same as a submitted one.
function isSameRequestedAmount(stored: string, submitted: string): boolean {
  if (stored.trim() === '') return false;
  const toNumber = (v: string): number => Number(v.trim().replace(/^\$/, '').replace(/,/g, ''));
  return toNumber(stored) === toNumber(submitted);
}

export async function recordPaymentRequestUpdate(
  dbPath: string,
  requestRef: string,
  action: string,
  actor: MpaDecisionActor,
  raw: unknown,
  env: Record<string, string | undefined> = process.env,
  mailer: Mailer = smtpMailer,
  now: Date = new Date()
): Promise<void> {
  if (typeof requestRef !== 'string' || !REQUEST_ID_PATTERN.test(requestRef)) throw new Error('Invalid payment request.');
  if (!REQUEST_UPDATE_ACTIONS.includes(action)) throw new Error('Invalid action.');
  const requestAction = action as RequestUpdateAction;
  const user = String(actor.name).trim();
  const actorEmail = String(actor.email).trim();
  if (user === '' || user.length > 254 || actorEmail === '') throw new Error('Decision user is required.');
  const nowIso = now.toISOString();

  const { id: requestId, decision } = findVisibleRequest(dbPath, requestRef, actorEmail);
  // ST-028 AC1-AC3: the group is checked by the route; the request state is checked here, before any write.
  // AB#ST-028, PERM-17 (criterion 1): Confirm Return of Funds is owners-only, so the actor must be one of the
  // request's owners (ASSIGNED_EMAILS, case-insensitive). Other visible users are refused as not allowed.
  // AB#ST-020, criterion 6 (BR-MPA-22, BR-MPA-24): Confirm Return of Funds is refused unless the stored Request Reason
  // is the Return of Funds reason, so a request POSTed for another reason is never changed. The check runs on the
  // stored value, here and inside the transaction, before any write.
  const guard = (db: DatabaseSync, id: number): void => {
    const facts = readRequestActionFacts(db, id, decision, now.getTime());
    if (!requestActionAllowed(requestAction, facts)) {
      throw new Error('Action not allowed.');
    }
    if (requestAction === 'Confirm Return of Funds') {
      if (!isRequestOwner(db, id, actorEmail)) throw new Error('Action not allowed.');
      if (!isReturnOfFundsRequestReason(facts.requestReason)) throw new Error('Action not allowed.');
    }
  };

  // ST-028 AC1-AC4: the state is refused before the body is parsed or any email is prepared.
  const precheck = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(precheck);
    guard(precheck, requestId);
  } finally {
    precheck.close();
  }

  if (requestAction === 'Update Routing') {
    // ST-028 (PERM-18): the re-route (ST-008) runs the guard inside its own transaction.
    await rerouteMpaPaymentRequest(dbPath, requestId, raw, env, mailer, user, guard);
    return;
  }

  // AB#ST-020, criteria 3, 6 (FR-MPA-11, BR-MPA-24, BR-MPA-25): Confirm Return of Funds needs one of the two responses.
  // The PMS email is prepared before any write, so a refused email changes nothing.
  let response = '';
  let returnDecisionNote = '';
  let returnEmail: { email: OutgoingEmail; testMode: boolean } | undefined;
  if (requestAction === 'Confirm Return of Funds') {
    response = parseReturnOfFundsResponse(raw);
    // AB#PAM-11, criterion 5: the optional decision note of the Return of Funds decision (refused when too long).
    returnDecisionNote = parseDecisionNote(raw);
    // Opening the store creates the PAM email tables (outbox and log) when they are missing.
    new ContactStore(dbPath).close();
    returnEmail = prepareReturnOfFundsEmail(dbPath, requestRef, response, user, nowIso, env);
  }
  // AB#ST-014, criteria 2-4 (VAL-01 to VAL-03): the Update Request values are validated on the server for every caller
  // (the pop-up and the actions route), before any write. Malformed input is refused, never stored.
  let updateValues: UpdateRequestValues | undefined;
  if (requestAction === 'Update Request') {
    const field = (key: string): string => {
      const v = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>)[key] : undefined;
      return typeof v === 'string' ? v.trim() : '';
    };
    const { errors, values } = validateUpdateRequestValues({
      requestReason: field('requestReason'),
      otherDetail: field('otherDetail'),
      requestedAmount: field('requestedAmount'),
    });
    if (Object.keys(errors).length > 0) {
      throw new Error(Object.values(errors).includes(VALUE_REQUIRED_MESSAGE) ? 'A value is required.' : 'Invalid intake message.');
    }
    updateValues = values;
  }
  let outboxRowId: number | undefined;
  const db = new DatabaseSync(dbPath);
  try {
    db.exec('BEGIN');
    try {
      guard(db, requestId);
      if (requestAction === 'Update Request' && updateValues) {
        // ST-028 (PERM-18), criterion 2: the requested amount and detail fields are stored with their history.
        // AB#ST-014, criterion 5: each changed field gets its own history event (withRequestChanges).
        const amount = updateValues.requestedAmount;
        const details = { ...parseMpaRequestDetails(raw), requestReason: updateValues.requestReason, otherDetail: updateValues.otherDetail };
        withRequestChanges(db, requestId, user, nowIso, () => {
          // AB#ST-014, criterion 5: the same amount typed in another format (for example "$1,000.25" for "1000.25") is not
          // a change, so it is not written and not logged.
          const stored =
            (db
              .prepare("SELECT COALESCE(REQUESTED_AMOUNT, '') AS amount FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?")
              .get(requestId) as unknown as { amount: string } | undefined)?.amount ?? '';
          if (!isSameRequestedAmount(stored, amount)) storeRequestedAmount(db, requestId, amount);
          storeRequestDetails(db, requestId, details);
        });
      } else {
        // ST-028 (PERM-17), criterion 1: Confirm Return of Funds is recorded as a history event with its user and time.
        db.prepare(
          'INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR, FIELD, OLD_VALUE, NEW_VALUE) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(requestId, 'Action Taken', nowIso, user, 'Action', '', requestAction);
        // AB#ST-029, criterion 3: the request becomes Return of Funds (terminal, Archive) in the same transaction.
        recordReturnOfFunds(db, requestId, requestRef, user, nowIso, DECISION_SOURCE_IN_APP, response, returnDecisionNote);
        if (returnEmail) {
          // AB#ST-020, criterion 6: the email is queued in the same transaction as the status change.
          const queued = db
            .prepare("INSERT INTO pam_email_outbox (payload, state, created_at) VALUES (?, 'pending', ?)")
            .run(
              JSON.stringify(decisionOutboxPayload(requestId, requestRef, returnEmail.email, returnEmail.testMode, nowIso, user)),
              nowIso
            );
          outboxRowId = Number(queued.lastInsertRowid);
        }
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  } finally {
    db.close();
  }

  // AB#ST-020, criterion 6: after the commit the email is sent (earlier pending emails are retried too). A send that
  // fails stays in the outbox and is retried; the response is then reported as not completed.
  if (outboxRowId !== undefined) {
    await retryPendingDecisionEmails(dbPath, mailer, env);
    const check = new DatabaseSync(dbPath);
    let stillPending = false;
    try {
      stillPending = check.prepare('SELECT 1 AS x FROM pam_email_outbox WHERE id = ?').get(outboxRowId) !== undefined;
    } finally {
      check.close();
    }
    if (stillPending) {
      throw new Error('The decision was saved, but the email to PMS could not be sent. It will be retried.');
    }
  }
}
