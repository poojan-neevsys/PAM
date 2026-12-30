import type { Mailer, OutgoingEmail } from '../mailer';
import { ContactStore } from '../contactStore';
import type { PaymentRequestEmailLog } from '../contactStore';
import { sendRoutingEmails } from '../mpaRouting';
import { claimOutboxEntry, releaseOutboxClaim } from '../mpaDecision/outbox';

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
// user, "System" for intake). The audit entry is written to the outbox before each send. A failed send keeps its entry as
// waiting (AB#R-71), so the scheduler sends it again; nothing is logged until it is sent. After a successful send the entry is completed; if completing fails it stays in the outbox
// as sent, and ContactStore completes it the next time it opens the database. So a sent email always gets its record.
export async function sendAuditedRoutingEmails(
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
      // AB#R-71, criterion 2 (never send one email twice): the entry is claimed before the send. When another run (the page
      // or the scheduler) holds it, this send is not made and the entry stays for that run.
      if (!claimOutboxEntry(dbPath, auditId, new Date())) throw new Error('Email is already being sent.');
      try {
        await mailer(email);
        withContactStore(dbPath, (store) => store.markEmailSent(auditId));
      } finally {
        // AB#R-71, criterion 1: a failed send is kept as waiting in the outbox (not removed), so the next scheduled run
        // sends it again. Nothing is logged for it until it is sent. The claim is released after the sent mark.
        releaseOutboxClaim(dbPath, auditId);
      }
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
