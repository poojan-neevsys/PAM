import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { isMpaProcessingEnabled } from '../featureFlags';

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
    // AB#R-65, criterion 1: Return of Funds tracking status (see src/returnOfFundsTracking.ts), NULL when not tracked.
    'RETURN_OF_FUNDS_TRACKING_STATUS',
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
