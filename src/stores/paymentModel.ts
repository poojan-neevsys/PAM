import { paymentRequestAlertTags as paymentRequestAlertTagsRule } from '../paymentRequestAlerts';

// AB#ST-002 (BR-MPA-05, BR-MPA-70) and AB#ST-017 (BR-GEN-07): the decided-request, payment request alert and role sort
// rules used by this store. They are kept here, not imported from paymentRequestAlerts.ts and gridColumns.ts, because
// the tests load this module directly and its relative imports must not need a file extension. Keep these in step with
// those modules.
export const PMT_REQ_TAGS = {
  needsRouting: 'PmtReq Needs Routing',
  overdue: 'PmtReq Overdue',
  dueSoon: 'PmtReq Due Soon',
  pending: 'PmtReq Pending',
} as const;

export const DECIDED_STATUSES: readonly string[] = ['Approved', 'Rejected', 'Cancelled', 'Return of Funds'];

// AB#ST-002, criterion 1 (BR-MPA-05): decided = a recorded decision, or a decided status (case and spaces ignored).
export function isDecidedRequest(input: { status: string; decision: string }): boolean {
  if (input.decision.trim() !== '') return true;
  const status = input.status.trim().toLowerCase();
  return DECIDED_STATUSES.some((s) => s.toLowerCase() === status);
}

// AB#ST-025, criteria 1-5 (BR-MPA-70) and AB#PAM-14, U-07 G-JOB-15 / G-PRQ-29 (AC17, AC18): alert tags of one payment request.
// The rule lives in paymentRequestAlerts.ts (Due Soon window on the Eastern weekday and the 8 PM ET due hour); this store
// uses that same rule so the queue, Home and the report agree.
export function paymentRequestAlertTags(input: { status: string; decision: string; dueAt: string }, now: Date): string[] {
  return paymentRequestAlertTagsRule(input, now);
}

export interface PaymentRequestRow {
  id: number;
  requestNumber: string;
  alert: string;
  // AB#ST-025 / BR-MPA-70: computed alert tags (PmtReq ...) of an undecided request; empty when none.
  alertTags?: string[];
  fain: string;
  // AB#R-68, criterion 1: each FAIN of the request on its own (fain joins them).
  fainValues?: string[];
  recipient: string;
  receivedDate: string;
  dueDate: string;
}

// ST-010: one row of the Payment Requests Queue (filter fields of the grant, owners and decision).
export interface PaymentQueueRow extends PaymentRequestRow {
  decision: string;
  decisionBy: string;
  decisionOn: string;
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  // GrantSolutions module of the grant: "GMM" or "MGM".
  gsModule: string;
  gms: string;
  gmo: string;
  // GMS and GMO names of the grant, joined; empty when the grant has no owner yet.
  owners: string;
  // AB#ST-003, criterion 1: each FAIN and recipient name of the Request ID on its own (fain and recipient join them).
  fainValues?: string[];
  recipientValues?: string[];
}

// ST-012: one grant line of a Payment Request Detail (a Request ID can link to more than one grant).
export interface PaymentRequestGrantLine {
  grantId: number;
  fain: string;
  recipient: string;
  grantProgram: string;
  programOffice: string;
  documentNumber: string;
  // GMS and GMO assignment emails of the grant.
  ownerEmails: string[];
  // AB#PAM-15, G-PRD-21 (AC1-AC3): Grant Summary card values. Dates are yyyy-mm-dd; empty when not recorded.
  // Current PMS budget period of the routed document number.
  budgetStart: string;
  budgetEnd: string;
  // Overall project period of the grant.
  projectPeriodStart: string;
  projectPeriodEnd: string;
  // Funding type of the grant (DISCRETIONARY for a discretionary grant); empty when not recorded.
  fundingType: string;
  // GrantSolutions module ("GMM" or "MGM") and OGM portfolio of the grant.
  gsModule: string;
  portfolio: string;
}

// ST-012: an email received for or sent by a payment request (PAM_EMAIL_RECEIVED / PAM_EMAIL_SENT).
export interface PaymentRequestEmail {
  // Value of the detail page's ?email= parameter: "received-<id>" or "sent-<id>".
  key: string;
  direction: 'Received' | 'Sent';
  // Empty for received emails (the sender is in senderEmail).
  senderName: string;
  senderEmail: string;
  toAddresses: string;
  ccAddresses: string;
  subject: string;
  body: string;
  // Empty for received emails.
  templateType: string;
  sentAt: string;
  // AB#R-71, criterion 4: the Emails tab tag of a sent email: Sent, Waiting (in the outbox, to be sent again) or Failed
  // (not sent within 24 hours of the first try). Empty for received emails.
  status?: 'Sent' | 'Waiting' | 'Failed';
}

// ST-012: a PAM_EMAIL_RECEIVED row as read for a payment request.
export type ReceivedEmailRow = Omit<PaymentRequestEmail, 'key' | 'direction' | 'senderName' | 'templateType'> & { id: number };

export const toReceivedEmail = ({ id, ...r }: ReceivedEmailRow): PaymentRequestEmail => ({
  ...r,
  key: `received-${id}`,
  direction: 'Received',
  senderName: '',
  templateType: '',
});

// ST-012 criterion 2: the workflow values of a payment request kept by the MPA intake (PAM_WF_PAYMENT_REQUEST).
export interface PaymentRequestWorkflow {
  // STATUS as stored by intake and routing ('Needs Routing', 'Open', ...); empty when unknown.
  status: string;
  // Requested amount from the intake details; empty when none was given.
  requestedAmount: string;
  // Owner emails the request was routed to (ASSIGNED_EMAILS); empty until routed.
  ownerEmails: string[];
  // ST-012 criterion 3: request reason, other detail, subaccount and payee account numbers; empty when none.
  requestReason: string;
  otherDetail: string;
  subaccountNumber: string;
  payeeAccountNumber: string;
}

// AB#ST-029, criterion 1 (FR-MPA-03, FR-HOME-02): one payment request as PAM_WF_PAYMENT_REQUEST holds it. The queue, Home,
// Payment Request Detail and the decision all read this table (payment_request is no longer read).
export interface PaymentWorkflowRow {
  id: number;
  requestNumber: string;
  status: string;
  // Recorded decision: the status of a decided request, '' otherwise.
  decision: string;
  decisionBy: string;
  decisionOn: string;
  // ROUTED_DOCUMENT_NUMBER: the document number the request was routed for ('' when none).
  documentNumber: string;
  receivedAt: string;
  dueAt: string;
  // ASSIGNED_EMAILS: the owners the request was routed to.
  ownerEmails: string[];
}

// One grant a document number belongs to, with the grant values the queue and the Detail page show.
export interface PaymentGrantRef {
  grantId: number;
  fain: string;
  recipient: string;
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  gsModule: string;
}

// AB#ST-010, criterion 1 (NFR-AUD-02): an attachment of a sent email, stored with the email record.
export interface SentEmailAttachment {
  filename: string;
  contentType: string;
  content: Uint8Array;
}

// AB#ST-010, criterion 1 (NFR-AUD-02): a payment request email as logged (full text, HTML part and attachments).
export interface PaymentRequestEmailLog {
  senderName: string;
  senderEmail: string;
  to: string[];
  cc: string[];
  subject: string;
  body: string;
  // The HTML part of the email (empty when none).
  html?: string;
  templateType: string;
  testMode: boolean;
  attachments?: SentEmailAttachment[];
}
