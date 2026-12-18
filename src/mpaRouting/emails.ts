import type { OutgoingAttachment, OutgoingEmail } from '../mailer';
import { MpaRoutingSettings } from './assignments';

// AB#ST-022, criterion 2 (BR-MPA-33): the label before the 36-character Decision Key in a decision email body.
export const DECISION_KEY_LABEL = 'Decision Key (DO NOT EDIT): ';

const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// Values of the request and of the original PMS email that the assignment email shows.
export interface AssignmentEmailDetails {
  paymentRequestId: string;
  // AB#ST-022, criterion 1 (N-02): the request's Decision Key, carried in the pre-filled decision emails.
  decisionKey?: string;
  receivedDate: string;
  dueDate: string;
  grantNumber: string;
  documentNumber: string;
  recipientName: string;
  requestedAmount: string;
  original: {
    from: string;
    sent: string;
    to: string;
    cc: string;
    subject: string;
    text: string;
  };
  // Attachments of the original PMS email kept with the request (ST-001 AC2).
  attachments: OutgoingAttachment[];
}

// N-01: "You Have a Payment Request Assignment for Document Number ###DocumentNumber###", from No Reply,
// HTML with a plain-text alternative. Every value is escaped for HTML.
export function buildAssignmentEmail(
  d: AssignmentEmailDetails,
  to: string,
  settings: MpaRoutingSettings
): OutgoingEmail {
  const subject = `You Have a Payment Request Assignment for Document Number ${d.documentNumber}`;
  const viewUrl = `${settings.baseUrl}/payment-requests/${encodeURIComponent(d.paymentRequestId)}`;
  // AB#ST-022, criterion 1 (FR-MPA-13, N-02): each link opens a pre-filled email to the decision address. The subject
  // holds the decision word and "Payment Request <ID>"; the body holds the decision, Request ID and Decision Key.
  const mailto = (action: 'Approve' | 'Reject' | 'Cancel') => {
    const decisionWord = { Approve: 'Approved', Reject: 'Rejected', Cancel: 'Cancelled' }[action];
    const subject = `${decisionWord} Payment Request ${d.paymentRequestId}`;
    const body = [
      '*DO NOT EDIT THIS MESSAGE*',
      'The following information will be sent to PAM for processing:',
      `Decision: ${decisionWord}`,
      `Payment Request ID: ${d.paymentRequestId}`,
      `${DECISION_KEY_LABEL}${d.decisionKey ?? ''}`,
    ].join('\n');
    return `mailto:${settings.decisionAddress}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };
  const fields: [string, string][] = [
    ['Payment Request ID', d.paymentRequestId],
    ['Date Received', d.receivedDate],
    ['Date Due By', d.dueDate],
    ['Grant #', d.grantNumber],
    ['Document #', d.documentNumber],
    ['Recipient Name', d.recipientName],
    ['Requested Amount', d.requestedAmount],
  ];
  const originalFields: [string, string][] = [
    ['From', d.original.from],
    ['Sent', d.original.sent],
    ['To', d.original.to],
    ['CC', d.original.cc],
    ['Subject', d.original.subject],
  ];
  const introSentence =
    'There is a PMS Payment Approval Request that has been assigned to you in the Post-Award Manager (PAM). A decision is due within three (3) business days.';
  const actions = [
    `Approve: ${mailto('Approve')}`,
    `Reject: ${mailto('Reject')}`,
    `Cancel: ${mailto('Cancel')}`,
  ];
  const text = [
    'Hello,',
    '',
    introSentence,
    ...fields.map(([k, v]) => `${k}: ${v}`),
    '',
    'Approve or Reject this request by clicking on the preceding links. The decision will be communicated to PMS and a confirmation email will be generated.',
    'Cancel if this request was created (1) erroneously, (2) for an account in Payment Restriction, or (3) for an account on Do Not Pay status. Once a request is cancelled, no further email correspondence will be sent out. Please continue to handle the request outside of PAM until further notice.',
    ...actions,
    `View this request: ${viewUrl}`,
    '',
    'Thank you,',
    'PAM Support Team',
    '',
    '----- Original email -----',
    ...originalFields.map(([k, v]) => `${k}: ${v}`),
    '',
    d.original.text,
  ].join('\n');
  const html = [
    '<p>Hello,</p>',
    `<p>${escapeHtml(introSentence)}</p>`,
    '<ul>',
    ...fields.map(([k, v]) => `<li>${escapeHtml(k)}: ${escapeHtml(v)}</li>`),
    '</ul>',
    '<p>Approve or Reject this request by clicking on the preceding links. The decision will be communicated to PMS and a confirmation email will be generated.</p>',
    '<p>Cancel if this request was created (1) erroneously, (2) for an account in Payment Restriction, or (3) for an account on Do Not Pay status. Once a request is cancelled, no further email correspondence will be sent out. Please continue to handle the request outside of PAM until further notice.</p>',
    `<p><a href="${escapeHtml(mailto('Approve'))}">Approve</a> <a href="${escapeHtml(mailto('Reject'))}">Reject</a> <a href="${escapeHtml(mailto('Cancel'))}">Cancel</a></p>`,
    `<p>You can view this request <a href="${escapeHtml(viewUrl)}">here</a>.</p>`,
    '<p>Thank you,<br>PAM Support Team</p>',
    '<hr>',
    '<p><b>Original email</b></p>',
    '<p>' + originalFields.map(([k, v]) => `${escapeHtml(k)}: ${escapeHtml(v)}`).join('<br>') + '</p>',
    `<p>${escapeHtml(d.original.text)}</p>`,
  ].join('');
  return {
    from: { name: 'No Reply', email: settings.noReplyAddress },
    to: [to],
    cc: [],
    bcc: [],
    subject,
    text,
    html,
    attachments: d.attachments.map((a) => ({ filename: a.filename, contentType: a.contentType, content: a.content })),
    // AB#ST-060, criterion 1: MPA email (test mode from pam.mpa.testMode).
    emailType: 'mpa',
  };
}

// ST-009 AC1 (N-03): the original PMS email and its attachments, shown in the dead-letter email.
export interface DeadLetterOriginal {
  from: string;
  sent: string;
  to: string;
  cc: string;
  subject: string;
  text: string;
  attachments: OutgoingAttachment[];
}

// AC3 (FR-MPA-02) / ST-009 AC1 (N-03): "[Action Required] Unable to Process Payment Request [ID]" to the dead-letter
// mailbox. The body is the N-03 text followed by the original email. The support sentence always carries
// PAM_SUPPORT_MAILBOX, so the email is refused (throws) when that setting is empty instead of omitting the sentence.
export function buildDeadLetterEmail(
  paymentRequestId: string,
  settings: MpaRoutingSettings,
  to: string = settings.deadLetterMailbox,
  original?: DeadLetterOriginal
): OutgoingEmail {
  if (settings.supportMailbox === '') {
    throw new Error('PAM support mailbox is not configured.');
  }
  const support = ` If you have any questions, please contact ${settings.supportMailbox}.`;
  const introSentence = [
    'We received a Payment Request, but were unable to identify an associated GMO, GMS, or Payment Review Inbox for routing.',
    `Please update the routing information for Payment Request ${paymentRequestId}.`,
    'Please note that the Payment Request will expire in three (3) business days from the original received date, regardless of its routing status.',
    'Cancel if this request was created (1) erroneously, (2) for an account in Payment Restriction, or (3) for an account on Do Not Pay status.',
    'Once a request is cancelled, no further email correspondence will be sent out.',
    'Please continue to handle the request outside of PAM until further notice.',
  ].join(' ') + support;
  const originalFields: [string, string][] = original
    ? [
        ['From', original.from],
        ['Sent', original.sent],
        ['To', original.to],
        ['CC', original.cc],
        ['Subject', original.subject],
      ]
    : [];
  const text = [
    'Hello,',
    '',
    introSentence,
    '',
    'Thank you,',
    'PAM Support Team',
    ...(original
      ? ['', '----- Original email -----', ...originalFields.map(([k, v]) => `${k}: ${v}`), '', original.text]
      : []),
  ].join('\n');
  const html = [
    '<p>Hello,</p>',
    `<p>${escapeHtml(introSentence)}</p>`,
    '<p>Thank you,<br>PAM Support Team</p>',
    ...(original
      ? [
          '<hr>',
          '<p><b>Original email</b></p>',
          `<p>${originalFields.map(([k, v]) => `${escapeHtml(k)}: ${escapeHtml(v)}`).join('<br>')}</p>`,
          `<p>${escapeHtml(original.text).replace(/\n/g, '<br>')}</p>`,
        ]
      : []),
  ].join('');
  return {
    from: { name: 'No Reply', email: settings.noReplyAddress },
    to: [to],
    cc: [],
    bcc: [],
    subject: `[Action Required] Unable to Process Payment Request ${paymentRequestId}`,
    text,
    html,
    attachments: (original?.attachments ?? []).map((a) => ({ filename: a.filename, contentType: a.contentType, content: a.content })),
    // AB#ST-060, criterion 1: MPA email (test mode from pam.mpa.testMode).
    emailType: 'mpa',
    // AB#FIX-03, criterion 3 (N-03): a system email, sent from the no-reply address.
    systemSender: true,
  };
}

const EMAIL_ADDRESS_PATTERN = /^[^\s@<>,;]+@[^\s@<>,;]+$/;

// ST-008 AC1 (N-01): before an assignment email is built, the view link must be an absolute http(s) URL
// (PAM_BASE_URL) and the Approve / Reject / Cancel links must target a valid MPA_DECISION_ADDRESS.
// Throws without echoing the value, so the routing transaction is rolled back.
export function assertAssignmentEmailSettings(settings: MpaRoutingSettings): void {
  let viewable = false;
  try {
    const url = new URL(settings.baseUrl);
    viewable = url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    viewable = false;
  }
  if (!viewable) throw new Error('PAM base URL is not configured.');
  if (!EMAIL_ADDRESS_PATTERN.test(settings.decisionAddress)) {
    throw new Error('MPA decision address is not configured.');
  }
}

// AB#ST-015, criterion 4 (VAL-10): local part (RFC 5322 atext, dot-separated, no leading, trailing or doubled dot).
const EMAIL_LOCAL_PART_PATTERN = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;

// AB#ST-015, criterion 4 (VAL-10): domain of at least two labels; each label starts and ends with a letter or digit,
// may contain hyphens inside, is at most 63 characters; the top-level label is letters only.
const EMAIL_DOMAIN_PATTERN = /^(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;

// AB#ST-015, criterion 4 (VAL-10): true only for a well-formed address (rejects e.g. "a@.example.com" and "a@example").
export function isValidEmailAddress(value: string): boolean {
  const v = value.trim();
  if (v.length === 0 || v.length > 254) return false;
  const at = v.lastIndexOf('@');
  if (at <= 0 || at === v.length - 1) return false;
  const local = v.slice(0, at);
  const domain = v.slice(at + 1);
  return local.length <= 64 && EMAIL_LOCAL_PART_PATTERN.test(local) && EMAIL_DOMAIN_PATTERN.test(domain);
}
