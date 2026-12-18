import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { assertStoredRequestStatus } from '../paymentRequestAlerts';
import { EMPTY_REQUEST_CHANGE_STATE, insertReceivedEmail, readRequestChangeState, recordRequestChanges } from './requests';
import { formatPaymentRequestId } from './routingEmails';
import { MpaInboundEmail, MpaIntakeOutcome, MpaIntakeResult, MpaIntakeSettings } from './schema';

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
