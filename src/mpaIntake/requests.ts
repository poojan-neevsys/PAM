import { DatabaseSync } from 'node:sqlite';
import { MpaRequestDetails } from './parse';
import { MpaInboundEmail, ensureMpaIntakeSchema } from './schema';

// ST-012 (Request Summary): keeps the requested amount of the intake details with the request. Runs inside the
// creation or re-routing transaction.
export function storeRequestedAmount(db: DatabaseSync, requestId: number, requestedAmount: string): void {
  db.prepare('UPDATE PAM_WF_PAYMENT_REQUEST SET REQUESTED_AMOUNT = ? WHERE ID = ?').run(requestedAmount, requestId);
}

// ST-012 criterion 3: request reason, other detail, subaccount and payee account numbers of the intake details.
// Runs inside the creation transaction.
// AB#ST-006, criterion 1 (NFR-SEC-07): the payee account is the PMS payee account code of the request, not a bank
// account. No Social Security number or bank account detail is read or stored by this function.
export function storeRequestDetails(db: DatabaseSync, requestId: number, d: MpaRequestDetails): void {
  db.prepare(
    'UPDATE PAM_WF_PAYMENT_REQUEST SET REQUEST_REASON = ?, OTHER_DETAIL = ?, SUBACCOUNT_NUMBER = ?, PAYEE_ACCOUNT_NUMBER = ? WHERE ID = ?'
  ).run(d.requestReason, d.otherDetail, d.subaccountNumber, d.payeeAccountNumber, requestId);
}

// ST-012 criterion 5: the request values a change is recorded for (History tab: field, old value, new value, user).
// AB#ST-012, criterion 5: every stored request field is covered, so creation, routing and re-routing all record changes.
interface RequestChangeState {
  status: string;
  requestedAmount: string;
  documentNumber: string;
  owners: string;
  dueDate: string;
  requestReason: string;
  otherDetail: string;
  subaccountNumber: string;
  payeeAccountNumber: string;
}

const REQUEST_CHANGE_FIELDS: [keyof RequestChangeState, string][] = [
  ['status', 'Status'],
  ['requestedAmount', 'Requested Amount'],
  ['documentNumber', 'Document Number'],
  ['owners', 'Owners'],
  ['dueDate', 'Due Date'],
  ['requestReason', 'Request Reason'],
  ['otherDetail', 'Other Detail'],
  ['subaccountNumber', 'Subaccount Number'],
  ['payeeAccountNumber', 'Payee Account Number'],
];

// The values of a request that does not exist yet (every field has no value).
export const EMPTY_REQUEST_CHANGE_STATE: RequestChangeState = {
  status: '',
  requestedAmount: '',
  documentNumber: '',
  owners: '',
  dueDate: '',
  requestReason: '',
  otherDetail: '',
  subaccountNumber: '',
  payeeAccountNumber: '',
};

export function readRequestChangeState(db: DatabaseSync, requestId: number): RequestChangeState {
  const row = db
    .prepare(
      `SELECT COALESCE(STATUS, '') AS status, COALESCE(REQUESTED_AMOUNT, '') AS requestedAmount,
              COALESCE(ROUTED_DOCUMENT_NUMBER, '') AS documentNumber, COALESCE(ASSIGNED_EMAILS, '') AS owners,
              COALESCE(DUE_AT, '') AS dueDate, COALESCE(REQUEST_REASON, '') AS requestReason,
              COALESCE(OTHER_DETAIL, '') AS otherDetail, COALESCE(SUBACCOUNT_NUMBER, '') AS subaccountNumber,
              COALESCE(PAYEE_ACCOUNT_NUMBER, '') AS payeeAccountNumber
       FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?`
    )
    .get(requestId) as unknown as RequestChangeState | undefined;
  return row ? { ...EMPTY_REQUEST_CHANGE_STATE, ...row } : { ...EMPTY_REQUEST_CHANGE_STATE };
}

// ST-012 criterion 5: one "Request Changed" event per changed field, with the field name, old and new value and the actor.
export function recordRequestChanges(
  db: DatabaseSync,
  requestId: number,
  before: RequestChangeState,
  after: RequestChangeState,
  actor: string,
  at: string
): void {
  const who = actor.trim() === '' ? 'System' : actor.trim();
  const insert = db.prepare(
    'INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR, FIELD, OLD_VALUE, NEW_VALUE) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  for (const [key, label] of REQUEST_CHANGE_FIELDS) {
    if (before[key] === after[key]) continue;
    insert.run(requestId, 'Request Changed', at, who, label, before[key], after[key]);
  }
}

// ST-012 criterion 5 (AC5): runs a change of the request and records one history event per field it changed.
// Runs inside the caller's transaction, so a failed change leaves no history behind.
export function withRequestChanges<T>(
  db: DatabaseSync,
  requestId: number,
  actor: string,
  at: string,
  change: () => T
): T {
  const before = readRequestChangeState(db, requestId);
  const result = change();
  recordRequestChanges(db, requestId, before, readRequestChangeState(db, requestId), actor, at);
  return result;
}

// Inserts one received email and its attachments. Runs inside the caller's transaction.
export function insertReceivedEmail(
  db: DatabaseSync,
  email: MpaInboundEmail,
  receivedAtIso: string,
  processed: boolean,
  outcome: string
): { emailId: number; attachmentIds: number[] } {
  const row = db
    .prepare(
      `INSERT INTO PAM_EMAIL_RECEIVED
        (FROM_ADDRESS, TO_ADDRESSES, CC_ADDRESSES, SUBJECT, BODY_TEXT, BODY_HTML, RECEIVED_AT, PROCESSED, OUTCOME)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      email.from,
      email.to.join(', '),
      email.cc.join(', '),
      email.subject,
      email.textBody,
      email.htmlBody,
      receivedAtIso,
      processed ? 1 : 0,
      outcome
    );
  const emailId = Number(row.lastInsertRowid);
  const insertAttachment = db.prepare(
    `INSERT INTO PAM_EMAIL_RECEIVED_ATTACHMENT
      (EMAIL_RECEIVED_ID, FILE_NAME, CONTENT_TYPE, SIZE_BYTES, CONTENT)
     VALUES (?, ?, ?, ?, ?)`
  );
  const attachmentIds: number[] = [];
  for (const a of email.attachments) {
    const inserted = insertAttachment.run(emailId, a.filename, a.contentType, a.content.byteLength, a.content);
    attachmentIds.push(Number(inserted.lastInsertRowid));
  }
  return { emailId, attachmentIds };
}

// AB#ST-010, criterion 1 (NFR-AUD-02): an inbound email whose processing failed is still stored with its full content.
// The intake transaction was rolled back, so this runs in its own transaction. The email is not processed and has no
// payment request.
export function storeFailedInboundEmail(db: DatabaseSync, email: MpaInboundEmail, receivedAt: Date): void {
  db.exec('BEGIN');
  try {
    insertReceivedEmail(db, email, receivedAt.toISOString(), false, 'processing-failed');
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// ST-012 AC4: stores an email received in reply to a payment request (for example an already-decided reply) and
// associates it with that request explicitly, so the request's Emails tab lists it. The caller runs it inside a
// transaction and makes sure the intake schema exists.
export function recordPaymentRequestReply(
  db: DatabaseSync,
  requestId: number,
  email: MpaInboundEmail,
  receivedAt: Date = new Date()
): number {
  const exists = db.prepare('SELECT 1 AS x FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?').get(requestId);
  if (!exists) throw new Error('Payment request not found.');
  // The reply is not a payment request of its own, so it is stored as not processed.
  const { emailId } = insertReceivedEmail(db, email, receivedAt.toISOString(), false, 'reply-to-request');
  db.prepare('INSERT INTO PAM_WF_PAYMENT_REQUEST_EMAIL_RECEIVED (REQUEST_ID, EMAIL_RECEIVED_ID) VALUES (?, ?)').run(
    requestId,
    emailId
  );
  return emailId;
}

// AB#PAM-10, criterion 4: one attachment kept with a payment request (its metadata only; the content is not read here).
export interface PaymentRequestAttachment {
  id: number;
  fileName: string;
  contentType: string;
  sizeBytes: number;
}

// AB#PAM-10, criterion 4: the attachments of a request, from the existing request-attachment link table, oldest first. Filtered by
// the Request ID in SQL, and the file content (CONTENT) is not selected.
export function readPaymentRequestAttachments(dbPath: string, requestRef: string): PaymentRequestAttachment[] {
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    return db
      .prepare(
        `SELECT a.ID AS id, a.FILE_NAME AS fileName, a.CONTENT_TYPE AS contentType, a.SIZE_BYTES AS sizeBytes
         FROM PAM_WF_PAYMENT_REQUEST r
         JOIN PAM_WF_PAYMENT_REQUEST_ATTACHMENT l ON l.REQUEST_ID = r.ID
         JOIN PAM_EMAIL_RECEIVED_ATTACHMENT a ON a.ID = l.EMAIL_RECEIVED_ATTACHMENT_ID
         WHERE r.REQUEST_REF = ?
         ORDER BY a.ID`
      )
      .all(requestRef) as unknown as PaymentRequestAttachment[];
  } finally {
    db.close();
  }
}
