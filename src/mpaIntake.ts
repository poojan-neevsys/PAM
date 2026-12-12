import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { smtpMailer } from './mailer';
import type { Mailer, OutgoingEmail } from './mailer';
import {
  readMpaRoutingSettings,
  resolveRoutingInput,
  routePaymentRequest,
  sendRoutingEmails,
} from './mpaRouting';
import type { MpaRoutingDetails } from './mpaRouting';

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
    processing: env.PAM_MPA_PROCESSING?.trim().toLowerCase() === 'true',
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
      const inserted = insertAttachment.run(
        emailId,
        a.filename,
        a.contentType,
        a.content.byteLength,
        a.content
      );
      attachmentIds.push(Number(inserted.lastInsertRowid));
    }

    let requestId: number | null = null;
    let paymentRequestId: string | null = null;
    if (processed) {
      // ST-003 AC1/AC2: status Open when the grant was found, otherwise Needs Routing.
      // ST-003 AC1: the decision key is a random UUID.
      const status = grantFound ? 'Open' : 'Needs Routing';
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
      db.prepare(
        `INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT)
         VALUES (?, ?, ?)`
      ).run(requestId, 'Request Created', receivedAtIso);
      // AC2/AC3 (ST-001): attachments are kept with the request.
      const linkAttachment = db.prepare(
        `INSERT INTO PAM_WF_PAYMENT_REQUEST_ATTACHMENT
          (REQUEST_ID, EMAIL_RECEIVED_ATTACHMENT_ID)
         VALUES (?, ?)`
      );
      for (const attachmentId of attachmentIds) {
        linkAttachment.run(requestId, attachmentId);
      }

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
  mailer: Mailer = smtpMailer
): Promise<MpaIntakeResult> {
  const settings = readMpaIntakeSettings(env);
  const routingSettings = readMpaRoutingSettings(env);
  const email = parseMpaIntakeMessage(raw);
  const details = parseMpaRoutingDetails(raw);
  const pending: OutgoingEmail[] = [];
  const db = new DatabaseSync(dbPath);
  let result: MpaIntakeResult;
  try {
    ensureMpaIntakeSchema(db);
    result = receiveMpaEmail(db, settings, email, new Date(), matchGrantFound(email), (requestId) => {
      const routing = routePaymentRequest(
        db,
        requestId,
        resolveRoutingInput(db, details, new Date()),
        routingSettings
      );
      pending.push(...routing.emails);
    });
  } finally {
    db.close();
  }
  // The transaction has committed; only now are the routing emails sent (PF-02, N-01).
  await sendRoutingEmails(pending, mailer);
  return result;
}

// ST-008 AC2/AC3 (FR-MPA-02, PF-02, BR-MPA-14): routes an existing request again (routing change). The
// previous owners and document number stored on the request decide who is emailed. The routing is
// committed before the emails are sent. Returns the routing status and the addresses that were notified.
export async function rerouteMpaPaymentRequest(
  dbPath: string,
  requestId: number,
  raw: unknown,
  env: Record<string, string | undefined> = process.env,
  mailer: Mailer = smtpMailer
): Promise<{ status: 'Open' | 'Needs Routing'; recipients: string[] }> {
  if (!Number.isInteger(requestId) || requestId < 1) throw new Error('Invalid payment request.');
  const routingSettings = readMpaRoutingSettings(env);
  const details = parseMpaRoutingDetails(raw);
  let emails: OutgoingEmail[] = [];
  let outcome: { status: 'Open' | 'Needs Routing'; recipients: string[] } = { status: 'Needs Routing', recipients: [] };
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    db.exec('BEGIN');
    try {
      const routing = routePaymentRequest(db, requestId, resolveRoutingInput(db, details, new Date()), routingSettings);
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
  await sendRoutingEmails(emails, mailer);
  return outcome;
}
