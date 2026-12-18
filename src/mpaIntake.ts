import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { smtpMailer } from './mailer';
import { isMpaProcessingEnabled } from './featureFlags';
import type { Mailer, OutgoingEmail } from './mailer';
import { ContactStore } from './contactStore';
import type { PaymentRequestEmailLog } from './contactStore';
import {
  fetchMissingGrant,
  isValidEmailAddress,
  parseAssignedEmails,
  readMpaRoutingSettings,
  resolveRoutingInput,
  routePaymentRequest,
  sendRoutingEmails,
  storeUpstreamGrant,
  uniqueEmails,
} from './mpaRouting';
import type { MpaRoutingDetails, UpstreamGrantSource } from './mpaRouting';
import { createUpstreamGrantSource } from './upstreamGrantSource';
import { assertStoredRequestStatus, isDecidedRequest } from './paymentRequestAlerts';

// ST-001 (FR-MPA-01, BR-MPA-60): MPA intake email storage, accept/ignore decision and request creation.

export interface MpaIntakeSettings {
  // pam.mpa.processing: intake switch (PAM_MPA_PROCESSING, off unless "true").
  processing: boolean;
  // pam.mpa.allowedSenderDomains (PAM_MPA_ALLOWED_SENDER_DOMAINS, comma-separated, lower-case compare).
  allowedSenderDomains: string[];
  // pam.mpa.intakeAddress (PAM_MPA_INTAKE_ADDRESS), one address per environment.
  intakeAddress: string;
}

export function readMpaIntakeSettings(
  env: Record<string, string | undefined> = process.env
): MpaIntakeSettings {
  return {
    // AB#ST-035, criterion 1 (NFR-MNT-04.2): the same switch as the Settings screen, read from the live environment per call.
    processing: isMpaProcessingEnabled(env),
    allowedSenderDomains: (env.PAM_MPA_ALLOWED_SENDER_DOMAINS ?? '')
      .split(',')
      .map((d) => d.trim().toLowerCase())
      .filter((d) => d !== ''),
    intakeAddress: (env.PAM_MPA_INTAKE_ADDRESS ?? '').trim(),
  };
}

export interface MpaInboundAttachment {
  filename: string;
  contentType: string;
  content: Uint8Array;
}

export interface MpaInboundEmail {
  from: string;
  to: string[];
  cc: string[];
  subject: string;
  textBody: string;
  htmlBody: string;
  attachments: MpaInboundAttachment[];
}

export type MpaIntakeOutcome =
  | 'processed'
  | 'intake-off'
  | 'not-addressed-to-intake'
  | 'sender-domain-not-allowed';

export interface MpaIntakeResult {
  emailId: number;
  processed: boolean;
  outcome: MpaIntakeOutcome;
  // Payment request created for a processed email; null for ignored emails.
  requestId: number | null;
  // Request ID in the PA-NNNNNNNN-YYYYMMDD format (BR-MPA-66); null for ignored emails.
  paymentRequestId: string | null;
}

// Creates the intake tables if they do not exist yet.
export function ensureMpaIntakeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS PAM_EMAIL_RECEIVED (
      ID INTEGER PRIMARY KEY AUTOINCREMENT,
      FROM_ADDRESS TEXT NOT NULL,
      TO_ADDRESSES TEXT NOT NULL,
      CC_ADDRESSES TEXT NOT NULL,
      SUBJECT TEXT NOT NULL,
      BODY_TEXT TEXT NOT NULL,
      BODY_HTML TEXT NOT NULL,
      RECEIVED_AT TEXT NOT NULL,
      PROCESSED INTEGER NOT NULL,
      OUTCOME TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS PAM_EMAIL_RECEIVED_ATTACHMENT (
      ID INTEGER PRIMARY KEY AUTOINCREMENT,
      EMAIL_RECEIVED_ID INTEGER NOT NULL REFERENCES PAM_EMAIL_RECEIVED(ID),
      FILE_NAME TEXT NOT NULL,
      CONTENT_TYPE TEXT NOT NULL,
      SIZE_BYTES INTEGER NOT NULL,
      CONTENT BLOB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS PAM_WF_PAYMENT_REQUEST (
      ID INTEGER PRIMARY KEY AUTOINCREMENT,
      EMAIL_RECEIVED_ID INTEGER NOT NULL REFERENCES PAM_EMAIL_RECEIVED(ID),
      RECEIVED_AT TEXT NOT NULL,
      DUE_AT TEXT NULL,
      DECISION_KEY TEXT NOT NULL,
      STATUS TEXT NOT NULL,
      REQUEST_REF TEXT NULL
    );
    CREATE TABLE IF NOT EXISTS PAM_WF_PAYMENT_REQUEST_ATTACHMENT (
      REQUEST_ID INTEGER NOT NULL REFERENCES PAM_WF_PAYMENT_REQUEST(ID),
      EMAIL_RECEIVED_ATTACHMENT_ID INTEGER NOT NULL REFERENCES PAM_EMAIL_RECEIVED_ATTACHMENT(ID),
      PRIMARY KEY (REQUEST_ID, EMAIL_RECEIVED_ATTACHMENT_ID)
    );
    CREATE TABLE IF NOT EXISTS PAM_WF_PAYMENT_REQUEST_EMAIL_RECEIVED (
      REQUEST_ID INTEGER NOT NULL REFERENCES PAM_WF_PAYMENT_REQUEST(ID),
      EMAIL_RECEIVED_ID INTEGER NOT NULL REFERENCES PAM_EMAIL_RECEIVED(ID),
      PRIMARY KEY (REQUEST_ID, EMAIL_RECEIVED_ID)
    );
    CREATE TABLE IF NOT EXISTS PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (
      ID INTEGER PRIMARY KEY AUTOINCREMENT,
      REQUEST_ID INTEGER NOT NULL REFERENCES PAM_WF_PAYMENT_REQUEST(ID),
      EVENT_TYPE TEXT NOT NULL,
      EVENT_AT TEXT NOT NULL
    );
  `);
  // ST-003 AC3: databases created before REQUEST_REF existed get the column added.
  const columns = db.prepare('PRAGMA table_info(PAM_WF_PAYMENT_REQUEST)').all() as { name: string }[];
  if (!columns.some((c) => c.name === 'REQUEST_REF')) {
    db.exec('ALTER TABLE PAM_WF_PAYMENT_REQUEST ADD COLUMN REQUEST_REF TEXT NULL');
  }
  // ST-008 AC1/AC2 (FR-MPA-02): owners as a semicolon list (ASSIGNED_EMAILS) and the document number
  // they were routed for, which decides who is emailed on re-route (BR-MPA-14).
  if (!columns.some((c) => c.name === 'ASSIGNED_EMAILS')) {
    db.exec('ALTER TABLE PAM_WF_PAYMENT_REQUEST ADD COLUMN ASSIGNED_EMAILS TEXT NULL');
  }
  if (!columns.some((c) => c.name === 'ROUTED_DOCUMENT_NUMBER')) {
    db.exec('ALTER TABLE PAM_WF_PAYMENT_REQUEST ADD COLUMN ROUTED_DOCUMENT_NUMBER TEXT NULL');
  }
  // ST-012 (Request Summary, Requested Amount): the requested amount from the intake details.
  if (!columns.some((c) => c.name === 'REQUESTED_AMOUNT')) {
    db.exec('ALTER TABLE PAM_WF_PAYMENT_REQUEST ADD COLUMN REQUESTED_AMOUNT TEXT NULL');
  }
  // ST-012 criterion 3 (Request Summary, Grant Summary): request reason, other detail, subaccount and payee account.
  for (const col of ['REQUEST_REASON', 'OTHER_DETAIL', 'SUBACCOUNT_NUMBER', 'PAYEE_ACCOUNT_NUMBER']) {
    if (!columns.some((c) => c.name === col)) {
      db.exec(`ALTER TABLE PAM_WF_PAYMENT_REQUEST ADD COLUMN ${col} TEXT NULL`);
    }
  }
  // ST-017 AC1: decision source, decision user and time, and the grant's PMS amounts at the decision.
  for (const col of [
    'DECISION_SOURCE',
    'DECISION_USER',
    'DECISION_AT',
    'PMS_AUTHORIZED_AMOUNT',
    'PMS_CHARGED_AMOUNT',
    'PMS_DISBURSED_AMOUNT',
    'PMS_EXPIRED_AMOUNT',
    // AB#PAM-11, criterion 5 (Decision reason): the decision note entered with Approve, Reject or Confirm Return of Funds.
    'DECISION_NOTE',
  ]) {
    if (!columns.some((c) => c.name === col)) {
      db.exec(`ALTER TABLE PAM_WF_PAYMENT_REQUEST ADD COLUMN ${col} TEXT NULL`);
    }
  }
  // ST-012 criterion 5 (History): the actor, changed field, old value and new value of each workflow event.
  const eventColumns = db.prepare('PRAGMA table_info(PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY)').all() as { name: string }[];
  for (const col of ['ACTOR', 'FIELD', 'OLD_VALUE', 'NEW_VALUE']) {
    if (!eventColumns.some((c) => c.name === col)) {
      db.exec(`ALTER TABLE PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
    }
  }
  migratePaymentRequestRows(db);
}

// AB#ST-029, criterion 1 (FR-MPA-03, BR-MPA-06): the queue, Home, Detail and decision read PAM_WF_PAYMENT_REQUEST only. Grant-level
// rows of the older payment_request table that have no workflow request yet are copied into PAM_WF_PAYMENT_REQUEST, one request per
// Request ID (its first row). Each copied request gets a stub received-email row, so its Request ID stays linked. The original
// rows are left in place and are no longer read. Runs on every schema check; a Request ID already stored is skipped.
function migratePaymentRequestRows(db: DatabaseSync): void {
  const tableExists = (name: string): boolean =>
    !!db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
  if (!tableExists('payment_request')) return;
  // Columns added to payment_request after its first release are read only when present (older databases).
  const legacyColumns = new Set(
    (db.prepare('PRAGMA table_info(payment_request)').all() as unknown as { name: string }[]).map((c) => c.name)
  );
  const legacyText = (column: string): string =>
    legacyColumns.has(column) ? `MAX(COALESCE(p.${column}, ''))` : "''";
  const pending = db
    .prepare(
      `SELECT p.request_number AS requestNumber, MIN(p.grant_id) AS grantId, MIN(p.received_date) AS receivedDate,
              MIN(p.due_date) AS dueDate, ${legacyText('alert')} AS alert, ${legacyText('decision')} AS decision,
              ${legacyText('decision_by')} AS decisionBy, ${legacyText('decision_on')} AS decisionOn
       FROM payment_request p
       WHERE COALESCE(p.request_number, '') <> ''
         AND p.request_number NOT IN (SELECT REQUEST_REF FROM PAM_WF_PAYMENT_REQUEST WHERE REQUEST_REF IS NOT NULL)
       GROUP BY p.request_number
       ORDER BY MIN(p.id)`
    )
    .all() as unknown as {
      requestNumber: string;
      grantId: number;
      receivedDate: string;
      dueDate: string | null;
      alert: string;
      decision: string;
      decisionBy: string;
      decisionOn: string;
    }[];
  if (pending.length === 0) return;
  // A date-only value is read as UTC midnight; a value that does not parse gives the migration time.
  const toIso = (value: string | null | undefined, fallback: string | null): string | null => {
    const ms = Date.parse((value ?? '').trim());
    return Number.isNaN(ms) ? fallback : new Date(ms).toISOString();
  };
  const nowIso = new Date().toISOString();
  const grantOwners = db.prepare(
    "SELECT DISTINCT TRIM(email) AS e FROM grant_assignment WHERE grant_id = ? AND TRIM(email) <> '' AND ((',' || REPLACE(role, ' ', '') || ',') LIKE '%,GMS,%' OR (',' || REPLACE(role, ' ', '') || ',') LIKE '%,GMO,%') ORDER BY e"
  );
  const grantDocument = tableExists('grant_alert')
    ? db.prepare("SELECT document_number AS d FROM grant_alert WHERE grant_id = ? AND document_number <> '' ORDER BY id LIMIT 1")
    : null;
  const addEmail = db.prepare(
    `INSERT INTO PAM_EMAIL_RECEIVED (FROM_ADDRESS, TO_ADDRESSES, CC_ADDRESSES, SUBJECT, BODY_TEXT, BODY_HTML, RECEIVED_AT, PROCESSED, OUTCOME)
     VALUES ('', '', '', ?, '', '', ?, 0, 'migrated-payment-request')`
  );
  const addRequest = db.prepare(
    `INSERT INTO PAM_WF_PAYMENT_REQUEST
      (EMAIL_RECEIVED_ID, RECEIVED_AT, DUE_AT, DECISION_KEY, STATUS, REQUEST_REF, ASSIGNED_EMAILS, ROUTED_DOCUMENT_NUMBER, DECISION_USER, DECISION_AT)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const p of pending) {
    const receivedAt = toIso(p.receivedDate, nowIso) ?? nowIso;
    const dueAt = toIso(p.dueDate, null);
    const decided = p.decision.trim();
    const status = decided !== '' ? decided : p.alert.trim() === 'Needs Routing' ? 'Needs Routing' : 'Open';
    const owners =
      status === 'Needs Routing'
        ? []
        : (grantOwners.all(p.grantId) as unknown as { e: string }[]).map((x) => x.e);
    const document = grantDocument ? (grantDocument.get(p.grantId) as unknown as { d: string } | undefined)?.d ?? '' : '';
    const email = addEmail.run(`Migrated payment request ${p.requestNumber}`, receivedAt);
    addRequest.run(
      Number(email.lastInsertRowid),
      receivedAt,
      dueAt,
      randomUUID(),
      status,
      p.requestNumber,
      owners.join(';'),
      document.trim(),
      p.decisionBy !== '' ? p.decisionBy : null,
      p.decisionOn !== '' ? toIso(p.decisionOn, p.decisionOn) : null
    );
  }
}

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
const EMPTY_REQUEST_CHANGE_STATE: RequestChangeState = {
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

function readRequestChangeState(db: DatabaseSync, requestId: number): RequestChangeState {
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
function recordRequestChanges(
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
function insertReceivedEmail(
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
function storeFailedInboundEmail(db: DatabaseSync, email: MpaInboundEmail, receivedAt: Date): void {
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

// The log of one routing email: full text, HTML part and attachments (AB#ST-010, criterion 1, NFR-AUD-02).
function routingEmailLog(e: OutgoingEmail, testMode: boolean): PaymentRequestEmailLog {
  return {
    senderName: e.from.name,
    senderEmail: e.from.email,
    to: e.to,
    cc: e.cc,
    subject: e.subject,
    body: e.text,
    // AB#ST-010, criterion 1 (NFR-AUD-02): the HTML part is stored with the plain-text body.
    html: e.html ?? '',
    templateType: e.subject.startsWith('[Action Required]') ? 'Unable to Process Payment Request' : 'Payment Request Assignment',
    testMode,
    attachments: (e.attachments ?? []).map((a) => ({ filename: a.filename, contentType: a.contentType, content: a.content })),
  };
}

// Runs one store action on its own store handle and closes it.
function withContactStore<T>(dbPath: string, action: (store: ContactStore) => T): T {
  const store = new ContactStore(dbPath);
  try {
    return action(store);
  } finally {
    store.close();
  }
}

// ST-012 (Emails tab, AC4), AB#ST-009 criterion 1, AB#ST-010 criterion 1 (NFR-AUD-02): sends the routing emails of a
// payment request and logs each one against the request (log row, attachments, "Sent Email" history event, with the acting
// user, "System" for intake). The audit entry is written to the outbox before each send. A failed send removes its entry,
// because nothing was sent. After a successful send the entry is completed; if completing fails it stays in the outbox
// as sent, and ContactStore completes it the next time it opens the database. So a sent email always gets its record.
async function sendAuditedRoutingEmails(
  dbPath: string,
  requestId: number,
  emails: OutgoingEmail[],
  mailer: Mailer,
  testMode: boolean,
  actor: string = 'System'
): Promise<void> {
  const auditIds = new Map<OutgoingEmail, number>();
  await sendRoutingEmails(
    emails,
    async (email) => {
      const auditId = withContactStore(dbPath, (store) =>
        store.beginPaymentRequestEmailAudit(requestId, routingEmailLog(email, testMode), actor)
      );
      auditIds.set(email, auditId);
      try {
        await mailer(email);
      } catch (err) {
        try {
          withContactStore(dbPath, (store) => store.abandonEmailAudit(auditId));
        } catch {
          // The entry stays pending and is never completed, so no record is written for an email that was not sent.
        }
        throw err;
      }
      withContactStore(dbPath, (store) => store.markEmailSent(auditId));
    },
    (email) => {
      const auditId = auditIds.get(email);
      if (auditId === undefined) return;
      try {
        withContactStore(dbPath, (store) => store.completeEmailAudit(auditId));
      } catch {
        // Details of the email are not kept in the job log. The sent entry stays in the outbox and is completed on the next open.
      }
    }
  );
}

// ST-003 AC3 (BR-MPA-66): Request ID "PA-NNNNNNNN-YYYYMMDD" = 8-digit zero-padded database ID
// followed by the received date (UTC, YYYYMMDD).
// The ID segment is exactly 8 digits, so database IDs above 99999999 cannot be formatted.
export const MAX_PAYMENT_REQUEST_DATABASE_ID = 99_999_999;

export function formatPaymentRequestId(databaseId: number, receivedAt: Date): string {
  // ST-003 AC3: exhausted range throws instead of producing a malformed Request ID.
  // Inside receiveMpaEmail the throw rolls back the whole creation.
  if (
    !Number.isInteger(databaseId) ||
    databaseId < 1 ||
    databaseId > MAX_PAYMENT_REQUEST_DATABASE_ID
  ) {
    throw new Error('Payment request ID range is exhausted.');
  }
  const yyyymmdd = receivedAt.toISOString().slice(0, 10).replace(/-/g, '');
  return `PA-${String(databaseId).padStart(8, '0')}-${yyyymmdd}`;
}

// AB#ST-006, criterion 2: maskPaymentRequestId lives in paymentRequestMask.ts and is re-exported here for existing callers.
export { maskPaymentRequestId } from './paymentRequestMask';

// Extracts the bare address from "Name <user@domain>" or "user@domain".
export function extractAddress(raw: string): string {
  const angle = raw.match(/<([^>]+)>/);
  return (angle ? angle[1] : raw).trim();
}

// Lower-case domain of the sender address, or null when the address has no domain.
export function senderDomain(from: string): string | null {
  const address = extractAddress(from);
  const at = address.lastIndexOf('@');
  if (at < 0 || at === address.length - 1) return null;
  return address.slice(at + 1).trim().toLowerCase();
}

// AC1 (ST-001): the email must be addressed to the configured MPA intake address.
// Comparison is case-insensitive. An empty intake address matches nothing, so nothing is processed.
export function isAddressedToIntake(
  to: string[],
  intakeAddress: string
): boolean {
  const target = extractAddress(intakeAddress).toLowerCase();
  if (target === '') return false;
  return to.some((raw) => extractAddress(raw).toLowerCase() === target);
}

// BR-MPA-60: processed only when intake is on, the email is addressed to the intake
// address (AC1) and the sender's domain is allowed.
export function decideMpaIntake(
  email: Pick<MpaInboundEmail, 'from' | 'to'>,
  settings: MpaIntakeSettings
): MpaIntakeOutcome {
  if (!settings.processing) return 'intake-off';
  if (!isAddressedToIntake(email.to, settings.intakeAddress)) return 'not-addressed-to-intake';
  const domain = senderDomain(email.from);
  if (domain === null || !settings.allowedSenderDomains.includes(domain)) {
    return 'sender-domain-not-allowed';
  }
  return 'processed';
}

// AC1-AC3: every email is stored in PAM_EMAIL_RECEIVED with its attachments.
// Only emails that pass BR-MPA-60 are marked processed, create one payment request
// and keep their attachments with that request. Ignored emails create no payment request.
// grantFound: whether the parsed grant is already in PAM (BR-MPA-63). Grant matching is not
// implemented in this module yet, so callers default to false and the request is Needs Routing.
// routeRequest (ST-003 AC4, FR-MPA-02): called after "Request Created" is written, inside the same
// transaction, so a routing failure rolls the creation back. Callers without routing pass nothing.
export function receiveMpaEmail(
  db: DatabaseSync,
  settings: MpaIntakeSettings,
  email: MpaInboundEmail,
  receivedAt: Date = new Date(),
  grantFound: boolean = false,
  routeRequest?: (requestId: number, status: string) => void
): MpaIntakeResult {
  const outcome = decideMpaIntake(email, settings);
  const processed = outcome === 'processed';
  const receivedAtIso = receivedAt.toISOString();

  db.exec('BEGIN');
  try {
    const { emailId, attachmentIds } = insertReceivedEmail(db, email, receivedAtIso, processed, outcome);

    let requestId: number | null = null;
    let paymentRequestId: string | null = null;
    if (processed) {
      // ST-003 AC1/AC2: status Open when the grant was found, otherwise Needs Routing.
      // AB#ST-029, criterion 1: a new request is created Open or Needs Routing, and only a stored status is written.
      // ST-003 AC1: the decision key is a random UUID.
      const status = assertStoredRequestStatus(grantFound ? 'Open' : 'Needs Routing');
      // ST-003 AC1: DUE_AT is NULL here; routing (ST-008, PF-02) sets it to three business days after receipt.
      const request = db
        .prepare(
          `INSERT INTO PAM_WF_PAYMENT_REQUEST
            (EMAIL_RECEIVED_ID, RECEIVED_AT, DUE_AT, DECISION_KEY, STATUS)
           VALUES (?, ?, NULL, ?, ?)`
        )
        .run(emailId, receivedAtIso, randomUUID(), status);
      requestId = Number(request.lastInsertRowid);

      // ST-003 AC3: Request ID is built from the database ID and the received date.
      paymentRequestId = formatPaymentRequestId(requestId, receivedAt);
      db.prepare('UPDATE PAM_WF_PAYMENT_REQUEST SET REQUEST_REF = ? WHERE ID = ?').run(
        paymentRequestId,
        requestId
      );

      // ST-003 AC4 / ST-001 AC5: history event "Request Created".
      // ST-012 criterion 5: the actor is the sender of the PMS email that created the request.
      db.prepare(
        `INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR)
         VALUES (?, ?, ?, ?)`
      ).run(requestId, 'Request Created', receivedAtIso, extractAddress(email.from));
      // ST-012 criterion 5: the status the request was created with is a recorded change, made by the sender.
      recordRequestChanges(
        db,
        requestId,
        EMPTY_REQUEST_CHANGE_STATE,
        readRequestChangeState(db, requestId),
        extractAddress(email.from),
        receivedAtIso
      );
      // AC2/AC3 (ST-001): attachments are kept with the request.
      const linkAttachment = db.prepare(
        `INSERT INTO PAM_WF_PAYMENT_REQUEST_ATTACHMENT
          (REQUEST_ID, EMAIL_RECEIVED_ATTACHMENT_ID)
         VALUES (?, ?)`
      );
      for (const attachmentId of attachmentIds) {
        linkAttachment.run(requestId, attachmentId);
      }
      // ST-012 AC4: the PMS email the request was created from is associated with the request (Emails tab).
      db.prepare('INSERT INTO PAM_WF_PAYMENT_REQUEST_EMAIL_RECEIVED (REQUEST_ID, EMAIL_RECEIVED_ID) VALUES (?, ?)').run(
        requestId,
        emailId
      );

      // ST-003 AC4 (FR-MPA-02): PAM then routes the request. Runs only when a routing flow is supplied.
      if (routeRequest) {
        routeRequest(requestId, status);
      }
    }

    db.exec('COMMIT');
    return { emailId, processed, outcome, requestId, paymentRequestId };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// One inbound email as delivered by the mail transport (JSON, attachments base64-encoded).
export interface MpaIntakeMessage {
  from: string;
  to: string[];
  cc?: string[];
  subject: string;
  textBody?: string;
  htmlBody?: string;
  attachments?: { filename: string; contentType: string; contentBase64: string }[];
  // ST-008 (FR-MPA-02, PF-02): optional routing details of the PMS request. documentNumber finds the grant and its
  // owners (no value means no grant, so the request is Needs Routing); the other two are shown in the assignment email.
  documentNumber?: string;
  recipientName?: string;
  requestedAmount?: string;
}

const BASE64_PATTERN = /^[A-Za-z0-9+/\r\n]*={0,2}$/;

// Validates the transport payload on the server side. Throws a generic error (no input echoed back).
export function parseMpaIntakeMessage(raw: unknown): MpaInboundEmail {
  const invalid = () => new Error('Invalid intake message.');
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw invalid();
  const m = raw as Record<string, unknown>;
  const text = (v: unknown, max: number, required = true): string => {
    if (v === undefined && !required) return '';
    if (typeof v !== 'string' || v.length > max) throw invalid();
    return v;
  };
  const list = (v: unknown): string[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v)) throw invalid();
    return v.map((x) => text(x, 320));
  };
  if (m.attachments !== undefined && !Array.isArray(m.attachments)) throw invalid();
  const attachments: MpaInboundAttachment[] = ((m.attachments as unknown[] | undefined) ?? []).map((a) => {
    if (typeof a !== 'object' || a === null) throw invalid();
    const att = a as Record<string, unknown>;
    const b64 = text(att.contentBase64, Number.MAX_SAFE_INTEGER);
    if (!BASE64_PATTERN.test(b64)) throw invalid();
    return {
      filename: text(att.filename, 255),
      contentType: text(att.contentType, 255),
      content: Buffer.from(b64, 'base64'),
    };
  });
  return {
    from: text(m.from, 320),
    to: list(m.to),
    cc: list(m.cc),
    subject: text(m.subject, 998),
    textBody: text(m.textBody, Number.MAX_SAFE_INTEGER, false),
    htmlBody: text(m.htmlBody, Number.MAX_SAFE_INTEGER, false),
    attachments,
  };
}

// ST-003 AC1/AC2 (BR-MPA-61 to 64, AC6): initial grant flag of an intake email. Parsing the document
// number, subaccount and payee account from the email text, and loading a grant from Upstream, are not
// specified in this repository, so the flag stays false here. The routing step (ST-008, resolveRoutingInput)
// finds the grant from the document number in the intake details and sets the final status.
export function matchGrantFound(_email: MpaInboundEmail): boolean {
  return false;
}

// AB#ST-002, criteria 1-4 (FR-MPA-01, BR-MPA-61, BR-MPA-62): the request details read from a PMS email. The
// subject and plain-text body are joined with " | " and searched in this order: discretionary document number,
// then (only if none) non-discretionary document number, subaccount, payee account, requested amount and reason.
// Patterns are the Appian constants of BR-MPA-62, used as-is.
const DISCRETIONARY_DOCUMENT_NUMBER_PATTERN = /(?<![@%])\b\d{2}([A-Z]{2,3})(?:\d{4,10})(?:C3|C5|C6)?/;
const NON_DISCRETIONARY_DOCUMENT_NUMBER_PATTERN = /\s\b\d{2,4}[A-Z]{2,4}([A-Z0-9]{4})/;
const SUBACCOUNT_PATTERN =
  /(?<![\w@.%])[A-Z]{4}\d{2}(?![\w@%])|(?<![\w@.%])\d{2,4}[A-Z]{2,4}([A-Z0-9]{4})(?![\w@%])|(?<![\w@.%])[A-Z]{3}\d{3}(?![\w@%])/;
const PAYEE_ACCOUNT_PATTERN = /(?<![\w@.%\/])(?=.*\d)(?=.*[a-zA-Z])[a-zA-Z\d]{4,5}[G|P|B|V|D|A|F][1-9]?(?![\w@%>])/;
const AMOUNT_PATTERN = /\$[0-9.,]*/;

// BR-MPA-30 request reasons, in list order. BLOCKED (AB#ST-002, criterion 3): the BR-MPA-30 values are not in this
// repository or in the story, so they are not invented here. Until they are supplied, no reason is found by default.
// processMpaIntakeMessage reads the ordered list from configuration (readMpaRequestReasons); callers may pass a list
// to parseMpaEmailDetails.
export const MPA_REQUEST_REASONS: readonly string[] = [];

// AB#ST-002, criterion 3: the BR-MPA-30 list is supplied by configuration (PAM_MPA_REQUEST_REASONS, reasons separated
// by ";", in list order). Unset means no list is supplied, so no reason is found. The list text is not invented here.
export function readMpaRequestReasons(env: Record<string, string | undefined> = process.env): readonly string[] {
  return (env.PAM_MPA_REQUEST_REASONS ?? '')
    .split(';')
    .map((r) => r.trim())
    .filter((r) => r !== '');
}

export interface ParsedMpaEmailDetails {
  documentNumber: string;
  subaccountNumber: string;
  payeeAccountNumber: string;
  requestedAmount: string;
  requestReason: string;
}

// AB#ST-002, criterion 1: the HTML body is reduced to plain text when no plain-text body was sent, so details that
// are only in the HTML body are still searched. Only text is kept; no markup is returned or rendered.
export function htmlBodyToText(html: string): string {
  const decode = (s: string): string =>
    s
      .replace(/&nbsp;/gi, ' ')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&amp;/gi, '&');
  return decode(
    html
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
      .replace(/<br\s*\/?>|<\/(p|div|tr|li|h[1-6])\s*>/gi, '\n')
      .replace(/<[^>]*>/g, ' ')
  )
    .replace(/[ \t\r\f\v]+/g, ' ')
    .trim();
}

// AB#ST-002, criteria 1-4: parses the request details from the subject and body together.
// The first match of each pattern is taken; no match gives an empty value.
export function parseMpaEmailDetails(
  subject: string,
  body: string,
  reasons: readonly string[] = MPA_REQUEST_REASONS
): ParsedMpaEmailDetails {
  // Criterion 1: subject and body joined with " | ", then searched.
  const text = `${subject} | ${body}`;
  const first = (pattern: RegExp): string => (text.match(pattern)?.[0] ?? '').trim();
  // Criterion 4: the non-discretionary document number is used only when there is no discretionary one.
  const documentNumber =
    first(DISCRETIONARY_DOCUMENT_NUMBER_PATTERN) || first(NON_DISCRETIONARY_DOCUMENT_NUMBER_PATTERN);
  // Criterion 2: the first "$" amount is the requested amount.
  const requestedAmount = first(AMOUNT_PATTERN);
  // Criterion 3: the first reason from the list, in list order, that is found in the text.
  const lowerText = text.toLowerCase();
  const requestReason = reasons.find((reason) => reason.trim() !== '' && lowerText.includes(reason.toLowerCase())) ?? '';
  return {
    documentNumber,
    subaccountNumber: first(SUBACCOUNT_PATTERN),
    payeeAccountNumber: first(PAYEE_ACCOUNT_PATTERN),
    requestedAmount,
    requestReason,
  };
}

// ST-008 (FR-MPA-02, PF-02): the routing details that come with an intake message. They are optional
// strings from the transport: documentNumber finds the grant and its owners; recipientName and
// requestedAmount are shown in the assignment email. Missing values are empty.
export function parseMpaRoutingDetails(raw: unknown): MpaRoutingDetails {
  const m = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const field = (key: string, max: number): string => {
    const v = m[key];
    if (v === undefined || v === null) return '';
    if (typeof v !== 'string' || v.length > max) throw new Error('Invalid intake message.');
    return v.trim();
  };
  return {
    documentNumber: field('documentNumber', 255),
    recipientName: field('recipientName', 200),
    requestedAmount: field('requestedAmount', 100),
  };
}

// ST-012 criterion 3: request details of the PMS request shown on the Payment Request Detail. They are optional
// strings from the transport; missing values are empty. Assumption: the transport names them requestReason,
// otherDetail, subaccountNumber and payeeAccountNumber.
export interface MpaRequestDetails {
  requestReason: string;
  otherDetail: string;
  subaccountNumber: string;
  payeeAccountNumber: string;
}

export function parseMpaRequestDetails(raw: unknown): MpaRequestDetails {
  const m = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const field = (key: string, max: number): string => {
    const v = m[key];
    if (v === undefined || v === null) return '';
    if (typeof v !== 'string' || v.length > max) throw new Error('Invalid intake message.');
    return v.trim();
  };
  return {
    requestReason: field('requestReason', 2000),
    otherDetail: field('otherDetail', 2000),
    subaccountNumber: field('subaccountNumber', 100),
    payeeAccountNumber: field('payeeAccountNumber', 100),
  };
}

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
  upstream: UpstreamGrantSource | null = createUpstreamGrantSource(env)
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
    result = receiveMpaEmail(db, settings, email, new Date(), matchGrantFound(email), (requestId) => {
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
    await sendAuditedRoutingEmails(dbPath, result.requestId, pending, mailer, routingSettings.testMode);
  }
  return result;
}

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
  await sendAuditedRoutingEmails(dbPath, requestId, emails, mailer, routingSettings.testMode, actor);
  return outcome;
}
