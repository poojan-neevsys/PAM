import type { OutgoingAttachment, OutgoingEmail } from '../mailer';
import { MpaRoutingSettings } from './assignments';

// AB#ST-022, criterion 2 (BR-MPA-33): the label before the 36-character Decision Key in a decision email body.
export const DECISION_KEY_LABEL = 'Decision Key (DO NOT EDIT): ';

const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// AB#PAM-14, G-JOB-03 (N-01): a stored instant ("YYYY-MM-DD HH:MM[:SS]" or ISO). A value with no zone is read as UTC.
function parseStoredInstant(value: string): Date | null {
  const t = value.trim();
  if (t === '') return null;
  const withZone = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(t) ? `${t.replace(' ', 'T')}Z` : t;
  const d = new Date(withZone);
  return isNaN(d.getTime()) ? null : d;
}

const ET_DATE_TIME_FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZoneName: 'short',
});

// AB#PAM-14, G-JOB-03 (N-01, N-03): "12/15/2026 12:37 PM EST" in US Eastern time with its zone abbreviation.
// A value that cannot be read is returned as given.
export function formatEtDateTime(value: string | Date): string {
  const instant = value instanceof Date ? value : parseStoredInstant(value);
  if (instant === null || isNaN(instant.getTime())) return typeof value === 'string' ? value : '';
  const parts: Record<string, string> = {};
  for (const p of ET_DATE_TIME_FORMAT.formatToParts(instant)) parts[p.type] = p.value;
  return `${parts.month.padStart(2, '0')}/${parts.day.padStart(2, '0')}/${parts.year} ${parts.hour}:${parts.minute} ${parts.dayPeriod} ${parts.timeZoneName}`;
}

const USD_FORMAT = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

// AB#PAM-14, G-JOB-05 (N-01): the requested amount as currency, "$12,545.00". A value that is not a plain number is returned as given.
export function formatRequestedAmount(value: string): string {
  const n = value.trim().replace(/[$,\s]/g, '');
  if (!/^\d+(\.\d+)?$/.test(n)) return value;
  return USD_FORMAT.format(Number(n));
}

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
// AB#PAM-14, G-JOB-01 (N-01): one email to all the recipients (the To list), not one email per recipient.
export function buildAssignmentEmail(
  d: AssignmentEmailDetails,
  to: readonly string[],
  settings: MpaRoutingSettings
): OutgoingEmail {
  const subject = `You Have a Payment Request Assignment for Document Number ${d.documentNumber}`;
  const viewUrl = `${settings.baseUrl}/payment-requests/${encodeURIComponent(d.paymentRequestId)}`;
  // AB#ST-022, criterion 1 (FR-MPA-13, N-02): each link opens a pre-filled email to the decision address. The subject
  // holds the decision word and "Payment Request <ID>"; the body holds the decision, Request ID and Decision Key.
  const mailto = (action: 'Approve' | 'Reject' | 'Cancel') => {
    const decisionWord = { Approve: 'Approved', Reject: 'Rejected', Cancel: 'Cancelled' }[action];
    const subject = `${decisionWord} Payment Request ${d.paymentRequestId}`;
    // AB#PAM-14, G-JOB-09 (N-02): the pre-filled decision body is framed by "=====" lines and "***DO NOT EDIT THIS MESSAGE***".
    const rule = '='.repeat(51);
    const body = [
      rule,
      '***DO NOT EDIT THIS MESSAGE***',
      'The following information will be sent to PAM for processing:',
      `Decision: ${decisionWord}`,
      `Payment Request ID: ${d.paymentRequestId}`,
      `${DECISION_KEY_LABEL}${d.decisionKey ?? ''}`,
      rule,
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
  // AB#PAM-14, G-JOB-02 (N-01, AC5): the intro ends with "(3) business days." in bold.
  const introLead =
    'There is a PMS Payment Approval Request that has been assigned to you in the Post-Award Manager (PAM). A decision is due within three ';
  const introBold = '(3) business days.';
  // AB#PAM-14, G-JOB-07 (N-01, AC6): the action links sit inside these sentences.
  const decisionRest =
    ' this request by clicking on the preceding links. The decision will be communicated to PMS and a confirmation email will be generated.';
  const cancelRest =
    ' if this request was created (1) erroneously, (2) for an account in Payment Restriction, or (3) for an account on Do Not Pay status. Once a request is cancelled, no further email correspondence will be sent out. Please continue to handle the request outside of PAM until further notice.';
  const viewLinkText = 'view this request here';
  const link = (href: string, text: string): string => `<a href="${escapeHtml(href)}">${escapeHtml(text)}</a>`;
  // AB#PAM-14, G-JOB-08 (N-01): From and To are links to the address; an empty value is shown as empty.
  const mailLink = (value: string): string => {
    const address = value.trim();
    return address === '' ? '' : link(`mailto:${address}`, address);
  };
  const text = [
    'Hello,',
    '',
    `${introLead}${introBold}`,
    '',
    ...fields.map(([k, v]) => `${k}: ${v}`),
    '',
    `Approve or Reject${decisionRest}`,
    `Cancel${cancelRest}`,
    `Approve: ${mailto('Approve')}`,
    `Reject: ${mailto('Reject')}`,
    `Cancel: ${mailto('Cancel')}`,
    `Additionally, you can ${viewLinkText}: ${viewUrl}`,
    '',
    'Thank you,',
    'PAM Support Team',
    '',
    '----------------------------------------',
    ...originalFields.map(([k, v]) => `${k}: ${v}`),
    '',
    d.original.text,
  ].join('\n');
  const originalHtmlFields = [
    ['From', mailLink(d.original.from)],
    ['Sent', escapeHtml(d.original.sent)],
    ['To', mailLink(d.original.to)],
    ['CC', escapeHtml(d.original.cc)],
    ['Subject', escapeHtml(d.original.subject)],
  ]
    .map(([k, v]) => `<b>${k}:</b> ${v}`)
    .join('<br>');
  const html = [
    '<p>Hello,</p>',
    `<p>${escapeHtml(introLead)}<b>${escapeHtml(introBold)}</b></p>`,
    `<p>${fields.map(([k, v]) => `<b>${escapeHtml(k)}:</b> ${escapeHtml(v)}`).join('<br>')}</p>`,
    `<p>${link(mailto('Approve'), 'Approve')} or ${link(mailto('Reject'), 'Reject')}${escapeHtml(decisionRest)}</p>`,
    `<p>${link(mailto('Cancel'), 'Cancel')}${escapeHtml(cancelRest)}</p>`,
    `<p>Additionally, you can ${link(viewUrl, viewLinkText)}.</p>`,
    '<p>Thank you,<br>PAM Support Team</p>',
    '<hr>',
    `<p>${originalHtmlFields}</p>`,
    `<p>${escapeHtml(d.original.text)}</p>`,
  ].join('');
  return {
    from: { name: 'No Reply', email: settings.noReplyAddress },
    to: [...to],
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
  // AB#PAM-14, G-JOB-10 (N-03): the body is separate paragraphs, as in n-03-needs-routing.html.
  const paragraphs = [
    `We received a Payment Request, but were unable to identify an associated GMO, GMS, or Payment Review Inbox for routing. Please update the routing information for Payment Request ${paymentRequestId}.`,
    'Please note that the Payment Request will expire in three (3) business days from the original received date, regardless of its routing status.',
    'Cancel if this request was created (1) erroneously, (2) for an account in Payment Restriction, or (3) for an account on Do Not Pay status. Once a request is cancelled, no further email correspondence will be sent out. Please continue to handle the request outside of PAM until further notice.',
    `If you have any questions, please contact ${settings.supportMailbox}.`,
  ];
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
    ...paragraphs,
    'Thank you,\nPAM Support Team',
    ...(original
      ? [`----- Original email -----\n${originalFields.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${original.text}`]
      : []),
  ].join('\n\n');
  const html = [
    '<p>Hello,</p>',
    ...paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`),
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
