import { DatabaseSync } from 'node:sqlite';
import type { Mailer, OutgoingAttachment, OutgoingEmail } from './mailer';
import { emailTestRecipientsRaw, isEmailTestModeSwitchOn, isTestModeEnabled } from './featureFlags';
// Role and assignment-activity rules, the same as in contactStore.ts (ST-023 / ST-025). They are kept here, not imported,
// because the tests load this module directly as TypeScript, and its relative imports must not need a file extension.
const PRIMARY_ASSIGNMENT_ROLES: readonly string[] = ['GMS Assignment', 'GMO Assignment', 'PO Assignment', 'PAO Assignment', 'Grant PI/PD', 'Grant ADO'];
// Stored role values (GRANT_ROLES codes, plus ADO) of the primary assignment roles.
const PRIMARY_ROLE_CODES: readonly string[] = ['GMS', 'GMO', 'PO', 'PAO', 'PI/PD', 'AO', 'ADO'];

// Roles may be a list or a comma-separated string.
function parseRoles(roles: string | null | undefined): string[] {
  if (roles === null || roles === undefined) return [];
  return roles.split(',').map((r) => r.trim()).filter((r) => r !== '');
}

// ST-025 criterion 1: primary if any held role is a primary assignment role.
function isPrimaryAssignment(roles: string | null | undefined): boolean {
  return parseRoles(roles).some((r) => PRIMARY_ASSIGNMENT_ROLES.includes(r) || PRIMARY_ROLE_CODES.includes(r));
}

// Calendar day (YYYY-MM-DD) of a date value, or null when there is none.
// AB#ST-044, criterion 2: a business rule compares calendar days on the US Eastern date, not the UTC date.
// A yyyy-mm-dd value is used as written; a date-time (stored in UTC, or with no zone read as UTC) is converted to its Eastern date.
function dayKey(d: string | Date | null | undefined): string | null {
  if (d === null || d === undefined || d === '') return null;
  if (d instanceof Date) return isNaN(d.getTime()) ? null : etDateString(d);
  const t = d.trim();
  if (t === '') return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const withZone = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(t) ? `${t}Z` : t;
  const parsed = new Date(withZone);
  return isNaN(parsed.getTime()) ? t.slice(0, 10) || null : etDateString(parsed);
}

// ST-023 / BR-ASG-01: active when flagged active and (start <= today and (no end or end >= today)) or (no start and end >= today).
function isActiveAssignment(
  a: { active: boolean; startDate?: string | Date | null; endDate?: string | Date | null },
  today: string | Date = new Date()
): boolean {
  if (a.active !== true) return false;
  const t = dayKey(today);
  if (t === null) return false;
  const start = dayKey(a.startDate);
  const end = dayKey(a.endDate);
  if (start !== null) return start <= t && (end === null || end >= t);
  return end !== null && end >= t;
}

// ST-008 (FR-MPA-02, PF-02, BR-MPA-10 to 14, N-01): routing of a payment request to its owners and the
// "You Have a Payment Request Assignment" email. The routing is run by the caller; this module does not
// open a transaction, so it can run inside the caller's transaction.

export interface MpaRoutingSettings {
  // pam.mpa.deadLetterMailbox (PAM_MPA_DEAD_LETTER_MAILBOX): receives "Unable to Process" emails.
  deadLetterMailbox: string;
  // PAM_SUPPORT_MAILBOX (ST-009 / N-03): <PAM_SUPPORT_MAILBOX> in the dead-letter email. Required for that email.
  supportMailbox: string;
  // PAM_MPA_NO_REPLY_ADDRESS: From address of every MPA email (display name "No Reply").
  noReplyAddress: string;
  // PAM_MPA_DECISION_ADDRESS: target of the Approve / Reject / Cancel links (N-02).
  decisionAddress: string;
  // PAM_BASE_URL: base of the link that lets the owner view the request (no trailing slash).
  baseUrl: string;
  // N-01 test mode: on outside production (NODE_ENV), the same rule as the other PAM emails (ST-019 AC2).
  testMode: boolean;
  // PAM_EMAIL_ADMINS: the test list. While test mode is on, every MPA email goes only to these addresses.
  testRecipients: string[];
}

export function readMpaRoutingSettings(
  env: Record<string, string | undefined> = process.env
): MpaRoutingSettings {
  return {
    deadLetterMailbox: (env.PAM_MPA_DEAD_LETTER_MAILBOX ?? '').trim(),
    supportMailbox: (env.PAM_SUPPORT_MAILBOX ?? '').trim(),
    noReplyAddress: (env.PAM_MPA_NO_REPLY_ADDRESS ?? '').trim(),
    decisionAddress: (env.PAM_MPA_DECISION_ADDRESS ?? '').trim(),
    baseUrl: (env.PAM_BASE_URL ?? '').trim().replace(/\/+$/, ''),
    // AB#ST-035, criterion 1 (NFR-MNT-04.2): the runtime test mode switch (PAM_TEST_MODE) also turns test mode on.
    // AB#ST-060, criteria 1-2 (TR-INT-06): pam.mpa.testMode (PAM_MPA_TEST_MODE) is on by default; off only when set to "false".
    testMode:
      isTestModeEnabled(env) ||
      (env.NODE_ENV ?? '').trim().toLowerCase() !== 'production' ||
      isEmailTestModeSwitchOn('mpa', env),
    // AB#ST-060, criterion 1: pam.mpa.testRecipients (PAM_MPA_TEST_RECIPIENTS), or the test list when that is empty.
    testRecipients: uniqueEmails(emailTestRecipientsRaw('mpa', env).split(/[;,]/)),
  };
}

// N-01 test mode: returns the addresses that receive a mail built for `list`. With test mode on, that is the
// test list only. Refuses (throws) when test mode is on without a test list, so no MPA mail reaches real owners.
export function mailTargets(list: readonly string[], settings: MpaRoutingSettings): string[] {
  if (!settings.testMode) return uniqueEmails(list);
  if (settings.testRecipients.length === 0) {
    throw new Error('Test mode is on but no test address is configured.');
  }
  return uniqueEmails(settings.testRecipients);
}

// A grant assignment as stored in grant_assignment (GrantSolutions or PAM source).
export interface RoutingAssignment {
  role: string;
  email: string;
  startDate: string;
  endDate: string;
  // ST-025 / BR-MPA-10: true when the assignment is a primary assignment (isPrimaryAssignment in contactStore).
  primary: boolean;
  // grant_assignment.source: only "GMM User Primary Assignment" or "PAM" can make an owner (BR-MPA-11).
  source: string;
}

// AB#ST-007, criterion 1 (BR-MPA-11): the assignment sources that can make an owner.
export const OWNER_ASSIGNMENT_SOURCES: readonly string[] = ['GMM User Primary Assignment', 'PAM'];

const normalizeEmail = (e: string): string => e.trim().toLowerCase();

// Trimmed, case-insensitive unique addresses in their first-seen order; empty entries are dropped.
export function uniqueEmails(list: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const email = raw.trim();
    const key = normalizeEmail(email);
    if (key === '' || seen.has(key)) continue;
    seen.add(key);
    out.push(email);
  }
  return out;
}

// ASSIGNED_EMAILS is stored as a semicolon list.
export function parseAssignedEmails(stored: string | null | undefined): string[] {
  return uniqueEmails((stored ?? '').split(';'));
}

export function joinAssignedEmails(emails: readonly string[]): string {
  return uniqueEmails(emails).join(';');
}

// BR-MPA-10/11 (FR-MPA-02): owners = active primary GMS and GMO assignments of the grant
// plus every active payment review inbox of the grant program (inboxEmails).
export function computeOwnerEmails(
  assignments: readonly RoutingAssignment[],
  inboxEmails: readonly string[],
  today: string | Date = new Date()
): string[] {
  const grantOwners = assignments
    // BR-MPA-10: only primary GMS / GMO assignments are owners.
    .filter((a) => a.primary === true)
    // AB#ST-007, criterion 1 (BR-MPA-11): only GrantSolutions primary assignments or PAM assignments.
    .filter((a) => OWNER_ASSIGNMENT_SOURCES.includes((a.source ?? '').trim()))
    .filter((a) => parseRoles(a.role).some((r) => r === 'GMS' || r === 'GMO'))
    .filter((a) => a.email.trim() !== '' && isActiveAssignment({ active: true, startDate: a.startDate, endDate: a.endDate }, today))
    .map((a) => a.email);
  return uniqueEmails([...grantOwners, ...inboxEmails]);
}

// BR-MPA-14 (FR-MPA-02 AC2, PF-02): on re-route, if the document number changed or there were no owners
// before, every owner is emailed; otherwise only owners that were added.
export function selectAssignmentRecipients(
  previous: { owners: readonly string[]; documentNumber: string },
  current: { owners: readonly string[]; documentNumber: string }
): string[] {
  const owners = uniqueEmails(current.owners);
  if (previous.owners.length === 0 || previous.documentNumber.trim() !== current.documentNumber.trim()) {
    return owners;
  }
  const before = new Set(previous.owners.map(normalizeEmail));
  return owners.filter((o) => !before.has(normalizeEmail(o)));
}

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

// ST-008 (PF-02 / N-01): "A decision is due within three (3) business days." Business days are Monday to Friday;
// no holiday calendar is defined in this repository, so holidays are not skipped.
// AB#ST-044, criterion 2: the calendar days are the US Eastern dates of the start instant, so weekdays are evaluated on
// the Eastern calendar. The returned instant keeps the Eastern wall-clock time of the start.
export function addBusinessDays(start: Date, days: number): Date {
  const w = etWallClock(start);
  let day = Date.UTC(w.year, w.month - 1, w.day);
  let left = days;
  while (left > 0) {
    day += DAY_MS;
    const weekday = new Date(day).getUTCDay();
    if (weekday !== 0 && weekday !== 6) left -= 1;
  }
  const target = new Date(day);
  const atHour = etWallClockToInstant(target.getUTCFullYear(), target.getUTCMonth() + 1, target.getUTCDate(), w.hour);
  return new Date(atHour.getTime() + (w.minute * 60 + w.second) * 1000);
}

// AB#ST-006, criteria 1-4 (FR-MPA-01, BR-MPA-01, BR-MPA-02): the due time of a request is 8:00 PM ET. Received before
// 8:00 PM ET: 3rd business day after the received date. Received at or after 8:00 PM ET: 4th business day. Business days
// are Monday to Friday. Federal holidays are not excluded (open decision D-003: not decided here, a question for the BA).
// The decision is made on the Eastern wall clock, not on the server (GMT) hour.
const DUE_TIME_ZONE = 'America/New_York';
const DUE_HOUR_ET = 20;
const DAY_MS = 86400000;

const etClockFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: DUE_TIME_ZONE,
  hour12: false,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

// The Eastern wall clock of an instant.
function etWallClock(instant: Date): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
  const parts: Record<string, string> = {};
  for (const p of etClockFormatter.formatToParts(instant)) parts[p.type] = p.value;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    // Some engines report midnight as "24" with hour12: false; 0-23 is wanted.
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

// Offset of Eastern time from UTC at an instant, in milliseconds (negative west of Greenwich).
function etOffsetMs(instant: Date): number {
  const w = etWallClock(instant);
  const wallAsUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return wallAsUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

// The instant of an Eastern wall-clock time (date and hour, on the hour).
function etWallClockToInstant(year: number, month: number, day: number, hour: number): Date {
  const asUtc = Date.UTC(year, month - 1, day, hour);
  // Two passes settle the offset, including when the guess lands on the other side of a DST change.
  const first = asUtc - etOffsetMs(new Date(asUtc));
  return new Date(asUtc - etOffsetMs(new Date(first)));
}

// AB#ST-006, criteria 3-4: the calendar date (YYYY-MM-DD) of an instant in Eastern Time.
export function etDateString(instant: Date): string {
  const w = etWallClock(instant);
  return `${String(w.year).padStart(4, '0')}-${String(w.month).padStart(2, '0')}-${String(w.day).padStart(2, '0')}`;
}

// AB#ST-006, criteria 1-4: the due time (8:00 PM ET) of a request received at receivedAt.
// Examples: Thu 11/19 5:00 PM ET -> Tue 11/24 8:00 PM ET; Thu 11/19 9:00 PM ET -> Wed 11/25 8:00 PM ET.
export function calculateDueTime(receivedAt: Date): Date {
  const received = etWallClock(receivedAt);
  // AC1 (before 8:00 PM ET): 3 business days. AC2 (at or after 8:00 PM ET): 4 business days.
  const businessDays = received.hour >= DUE_HOUR_ET ? 4 : 3;
  // Business days are counted on the Eastern calendar date of receipt (UTC arithmetic on a date-only value).
  let day = Date.UTC(received.year, received.month - 1, received.day);
  let left = businessDays;
  while (left > 0) {
    day += DAY_MS;
    const weekday = new Date(day).getUTCDay();
    if (weekday !== 0 && weekday !== 6) left -= 1;
  }
  const due = new Date(day);
  return etWallClockToInstant(due.getUTCFullYear(), due.getUTCMonth() + 1, due.getUTCDate(), DUE_HOUR_ET);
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

// Routing details of a request that come with the intake message (values of the original PMS email).
export interface MpaRoutingDetails {
  documentNumber: string;
  recipientName: string;
  requestedAmount: string;
  // AB#ST-065, criterion 2 (FR-MPA-07, BR-MPA-65): the subaccount and payee account numbers of the request. They route the
  // request only when no document number is given.
  subaccountNumber?: string;
  payeeAccountNumber?: string;
}

function tableExists(db: DatabaseSync, name: string): boolean {
  return !!db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
}

// AC1/AC3 (FR-MPA-02, PF-02): the grant of a document number, looked up in the grant data PAM already holds
// (document numbers of budgets, alerts and FFR reports). Returns null when no grant has that document number.
export function findGrantIdByDocumentNumber(db: DatabaseSync, documentNumber: string): number | null {
  const doc = documentNumber.trim();
  if (doc === '') return null;
  // AB#ST-005, criterion 1: grant_upstream_document holds the document numbers of grants loaded from Upstream.
  const tables = ['grant_document_budget', 'grant_alert', 'grant_ffr_report', 'grant_upstream_document'].filter((t) =>
    tableExists(db, t)
  );
  if (tables.length === 0) return null;
  const sql = tables
    .map((t) => `SELECT grant_id AS grantId FROM ${t} WHERE document_number = ?`)
    .join(' UNION ');
  const row = db
    .prepare(`${sql} ORDER BY grantId LIMIT 1`)
    .get(...tables.map(() => doc)) as unknown as { grantId: number } | undefined;
  return row ? Number(row.grantId) : null;
}

// AB#ST-007, criteria 1 and 3 (BR-MPA-10, split FAIN): the PMS document number summary of a parsed document number.
// Each row is a grant of the summary (grant_record: FAIN and grant program). The summary is the document number ->
// grant mapping PAM holds (budgets, alerts, FFR reports and grants loaded from Upstream). A split FAIN gives two (or
// more) rows; their owners are combined by the caller. Rows come in grant ID order.
export interface DocumentNumberSummaryGrant {
  grantId: number;
  fain: string;
  grantProgram: string;
}

export function findDocumentNumberSummary(db: DatabaseSync, documentNumber: string): DocumentNumberSummaryGrant[] {
  const doc = documentNumber.trim();
  if (doc === '') return [];
  const tables = ['grant_document_budget', 'grant_alert', 'grant_ffr_report', 'grant_upstream_document'].filter((t) =>
    tableExists(db, t)
  );
  if (tables.length === 0 || !tableExists(db, 'grant_record')) return [];
  const sql = tables
    .map((t) => `SELECT grant_id AS grantId FROM ${t} WHERE document_number = ?`)
    .join(' UNION ');
  const rows = db
    .prepare(
      `SELECT id AS grantId, fain AS fain, grant_program AS grantProgram FROM grant_record WHERE id IN (${sql}) ORDER BY id`
    )
    .all(...tables.map(() => doc)) as unknown as { grantId: number; fain: string; grantProgram: string | null }[];
  return rows.map((r) => ({ grantId: Number(r.grantId), fain: r.fain, grantProgram: r.grantProgram ?? '' }));
}

// AB#ST-007, criterion 3 (BR-MPA-10, split FAIN): every grant of the document number summary, in grant ID order.
export function findGrantIdsByDocumentNumber(db: DatabaseSync, documentNumber: string): number[] {
  return findDocumentNumberSummary(db, documentNumber).map((g) => g.grantId);
}

function tableColumns(db: DatabaseSync, table: string): Set<string> {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[];
  return new Set(rows.map((r) => r.name));
}

// BR-MPA-10 (FR-MPA-02): the grant's assignments with the primary flag, as computeOwnerEmails expects them.
// grant_assignment.source is read when the column exists (ContactStore adds it); when it is absent the source is
// empty, so the assignment is not an owner (BR-MPA-11 accepts only GrantSolutions primary or PAM sources).
export function loadGrantOwnerAssignments(db: DatabaseSync, grantId: number): RoutingAssignment[] {
  if (!tableExists(db, 'grant_assignment')) return [];
  const sourceSql = tableColumns(db, 'grant_assignment').has('source') ? 'source' : "'' AS source";
  const rows = db
    .prepare(
      `SELECT role, email, start_date AS startDate, end_date AS endDate, ${sourceSql} FROM grant_assignment WHERE grant_id = ? ORDER BY id`
    )
    .all(grantId) as unknown as { role: string; email: string; startDate: string; endDate: string; source: string | null }[];
  return rows.map((r) => ({
    role: r.role,
    email: r.email,
    startDate: r.startDate,
    endDate: r.endDate,
    primary: isPrimaryAssignment(r.role),
    source: r.source ?? '',
  }));
}

// BR-MPA-12 (FR-MPA-02, R20.1): reads the active flag of a payment review inbox. Accepts 1/true/Y/Yes/Active.
function isFlagOn(value: unknown): boolean {
  if (typeof value === 'number' || typeof value === 'bigint') return Number(value) === 1;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return ['1', 'true', 'y', 'yes', 'active'].includes(value.trim().toLowerCase());
  return false;
}

// BR-MPA-10 / BR-MPA-12 (FR-MPA-02): the active Payment Review Inboxes of a grant program, read from the
// payment_review_inbox table (grant_program, email, start_date, end_date and, when present, active).
// An inbox is used only when its active flag is on (when the table has one) and its dates include today.
// Without a grant program, or without the table, no inbox is added.
export function loadProgramInboxEmails(db: DatabaseSync, grantProgram: string, today: Date): string[] {
  const program = grantProgram.trim();
  if (program === '' || !tableExists(db, 'payment_review_inbox')) return [];
  const hasActive = tableColumns(db, 'payment_review_inbox').has('active');
  const activeSql = hasActive ? ', active AS active' : '';
  const rows = db
    .prepare(
      `SELECT email, start_date AS startDate, end_date AS endDate${activeSql} FROM payment_review_inbox WHERE grant_program = ? ORDER BY rowid`
    )
    .all(program) as unknown as { email: string; startDate: string; endDate: string; active?: unknown }[];
  return rows
    .filter((r) => r.email.trim() !== '')
    // BR-MPA-12: an inbox whose active flag is off is never used. Without an active column, dates alone decide.
    .filter((r) => isActiveAssignment({ active: hasActive ? isFlagOn(r.active) : true, startDate: r.startDate, endDate: r.endDate }, today))
    .map((r) => r.email);
}

// AB#ST-005, criterion 1 (FR-MPA-01, BR-MPA-64): an assignment of a grant as Upstream returns it.
export interface UpstreamGrantAssignment {
  role: string;
  name: string;
  email: string;
  startDate: string;
  endDate: string;
}

// AB#ST-005, criterion 1 (BR-MPA-64): a grant as Upstream ("Upstream Ingest Ad Hoc") returns it for a document number.
export interface UpstreamGrant {
  fain: string;
  status: string;
  recipient: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  gsModule: string;
  assignments: UpstreamGrantAssignment[];
}

// AB#ST-005, criterion 1 (BR-MPA-64): system boundary to Upstream. Returns null when Upstream does not know the
// document number. No Upstream endpoint is defined in this repository, so a source must be supplied by the caller.
export interface UpstreamGrantSource {
  findGrantByDocumentNumber(documentNumber: string): Promise<UpstreamGrant | null>;
}

// AB#ST-005, criterion 1 (BR-MPA-64): when the document number is not yet a grant in PAM, the grant is requested from
// Upstream. Returns the Upstream grant to load, or null when there is nothing to load (no document number, grant already
// in PAM, or Upstream has no grant for the document number). When a grant must be loaded but no Upstream source is
// available, this throws, so the request is not routed without its grant. Runs before the routing transaction starts,
// because the Upstream call is asynchronous.
export async function fetchMissingGrant(
  db: DatabaseSync,
  documentNumber: string,
  source: UpstreamGrantSource | null
): Promise<UpstreamGrant | null> {
  const doc = documentNumber.trim();
  if (doc === '') return null;
  if (findGrantIdByDocumentNumber(db, doc) !== null) return null;
  if (source === null) throw new Error('Grant lookup in Upstream is not available.');
  const grant = await source.findGrantByDocumentNumber(doc);
  return grant !== null && grant.fain.trim() !== '' ? grant : null;
}

// AB#ST-005, criterion 1 (BR-MPA-64): loads the Upstream grant into PAM before routing. Grants are matched by FAIN, so a
// grant already in PAM is reused and only its missing assignments are added. The requested document number is stored
// against the grant, so later lookups by document number find it (findGrantIdByDocumentNumber). Runs inside the
// caller's transaction.
export function storeUpstreamGrant(db: DatabaseSync, grant: UpstreamGrant, documentNumber: string = ''): number {
  const fain = grant.fain.trim();
  const existing = db.prepare('SELECT id FROM grant_record WHERE fain = ?').get(fain) as unknown as { id: number } | undefined;
  let grantId: number;
  if (existing) {
    grantId = Number(existing.id);
  } else {
    const inserted = db
      .prepare(
        'INSERT INTO grant_record (fain, status, recipient, region, grant_program, program_office, gs_module) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(fain, grant.status, grant.recipient, grant.region, grant.grantProgram, grant.programOffice, grant.gsModule);
    grantId = Number(inserted.lastInsertRowid);
  }
  const findAssignment = db.prepare('SELECT id FROM grant_assignment WHERE grant_id = ? AND role = ? AND name = ?');
  // AB#ST-007, criterion 1 (BR-MPA-11): assignments loaded from Upstream are GrantSolutions assignments, so their source is
  // stored as "GMM User Primary Assignment" (the only source that makes an owner from GrantSolutions). The column is set
  // only when grant_assignment has it.
  const hasSource = (db.prepare('PRAGMA table_info(grant_assignment)').all() as unknown as { name: string }[]).some(
    (c) => c.name === 'source'
  );
  const addAssignment = hasSource
    ? db.prepare(
        'INSERT INTO grant_assignment (grant_id, role, name, phone, email, start_date, end_date, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      )
    : db.prepare('INSERT INTO grant_assignment (grant_id, role, name, phone, email, start_date, end_date) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (const a of grant.assignments) {
    if (findAssignment.get(grantId, a.role, a.name)) continue;
    if (hasSource) {
      addAssignment.run(grantId, a.role, a.name, '', a.email, a.startDate, a.endDate, 'GMM User Primary Assignment');
    } else {
      addAssignment.run(grantId, a.role, a.name, '', a.email, a.startDate, a.endDate);
    }
  }
  // AB#ST-005, criterion 1: the document number the grant was loaded for, so the next lookup finds the grant in PAM.
  db.exec(
    `CREATE TABLE IF NOT EXISTS grant_upstream_document (
       grant_id INTEGER NOT NULL REFERENCES grant_record(id),
       document_number TEXT NOT NULL,
       PRIMARY KEY (grant_id, document_number)
     )`
  );
  const doc = documentNumber.trim();
  if (doc !== '') {
    db.prepare('INSERT OR IGNORE INTO grant_upstream_document (grant_id, document_number) VALUES (?, ?)').run(grantId, doc);
  }
  return grantId;
}

// AB#ST-065, criterion 2 (FR-MPA-07, BR-MPA-65): the document number of the latest routed request that has the same
// subaccount and payee account pair. Returns '' when no routed request has the pair (or a value is missing).
export function findRoutedDocumentNumberBySubaccountAndPayee(
  db: DatabaseSync,
  subaccountNumber: string,
  payeeAccountNumber: string
): string {
  const subaccount = subaccountNumber.trim();
  const payee = payeeAccountNumber.trim();
  if (subaccount === '' || payee === '' || !tableExists(db, 'PAM_WF_PAYMENT_REQUEST')) return '';
  const row = db
    .prepare(
      `SELECT COALESCE(ROUTED_DOCUMENT_NUMBER, '') AS documentNumber
       FROM PAM_WF_PAYMENT_REQUEST
       WHERE SUBACCOUNT_NUMBER = ? AND PAYEE_ACCOUNT_NUMBER = ? AND COALESCE(ROUTED_DOCUMENT_NUMBER, '') <> ''
       ORDER BY ID DESC
       LIMIT 1`
    )
    .get(subaccount, payee) as unknown as { documentNumber: string } | undefined;
  return row ? row.documentNumber.trim() : '';
}

// AC1-AC3 (FR-MPA-02): the routing input of a request: grant and owners found from its document number.
// Owners are the active primary GMS / GMO assignments of the grant plus the active Payment Review Inboxes of
// its grant program (BR-MPA-10 to 14). No grant (or no owner) gives an input that routes to Needs Routing.
// AB#ST-005, criterion 1: loadedGrantId is the grant just loaded from Upstream; it is used instead of a lookup.
// AB#ST-065, criterion 2: without a document number, the document number is found from the subaccount and payee pair.
export function resolveRoutingInput(
  db: DatabaseSync,
  details: MpaRoutingDetails,
  now: Date = new Date(),
  loadedGrantId: number | null = null
): RoutingInput {
  const documentNumber =
    details.documentNumber.trim() !== ''
      ? details.documentNumber
      : findRoutedDocumentNumberBySubaccountAndPayee(db, details.subaccountNumber ?? '', details.payeeAccountNumber ?? '');
  const base = {
    documentNumber,
    recipientName: details.recipientName,
    requestedAmount: details.requestedAmount,
  };
  // AB#ST-007, criterion 1 (BR-MPA-10): parsed document number -> PMS document number summary -> grant -> grant program.
  const summary = findDocumentNumberSummary(db, documentNumber);
  // AB#ST-007, criterion 3 (BR-MPA-11, split FAIN): the owners of every grant of the summary are combined.
  // The loaded grant (if any) is added to the summary grants; duplicates are removed.
  const grantIds = [...new Set([...(loadedGrantId !== null ? [loadedGrantId] : []), ...summary.map((g) => g.grantId)])];
  const fains: string[] = [];
  const owners: string[] = [];
  for (const grantId of grantIds) {
    const grant = db
      .prepare('SELECT fain, grant_program AS grantProgram FROM grant_record WHERE id = ?')
      .get(grantId) as unknown as { fain: string; grantProgram: string | null } | undefined;
    if (!grant) continue;
    fains.push(grant.fain);
    // AB#ST-007, criterion 1 (BR-MPA-11): owners = primary GMS/GMO assignments of the grant + active inboxes of its program.
    owners.push(
      ...computeOwnerEmails(loadGrantOwnerAssignments(db, grantId), loadProgramInboxEmails(db, grant.grantProgram ?? '', now), now)
    );
  }
  if (fains.length === 0) return { ...base, grantNumber: null, owners: [] };
  return {
    ...base,
    grantNumber: fains.join(', '),
    owners: uniqueEmails(owners),
  };
}

export interface RoutingInput {
  // Grant number of the matched grant; null when no grant was found.
  grantNumber: string | null;
  documentNumber: string;
  // Owners from computeOwnerEmails.
  owners: readonly string[];
  recipientName: string;
  requestedAmount: string;
}

export interface RoutingOutcome {
  status: 'Open' | 'Needs Routing';
  // Owners that are emailed by this routing.
  recipients: string[];
  // Emails to hand to the mailer (one per recipient, or the dead-letter email).
  emails: OutgoingEmail[];
}

// AC1-AC3 (FR-MPA-02, PF-02): stores the owners of the request, writes "Request is Routed" and builds the
// assignment emails. Without a grant or without owners the request is Needs Routing and only the
// dead-letter email is built. Call inside the transaction that created the request; send the emails after it commits.
export function routePaymentRequest(
  db: DatabaseSync,
  requestId: number,
  input: RoutingInput,
  settings: MpaRoutingSettings,
  now: Date = new Date(),
  // AB#ST-009, criterion 1: the user who routed the request (Update Routing); "System" for the automatic intake routing.
  actor: string = 'System'
): RoutingOutcome {
  if (settings.noReplyAddress === '') throw new Error('MPA no-reply address is not configured.');
  const row = db
    .prepare(
      `SELECT r.REQUEST_REF AS ref, r.RECEIVED_AT AS receivedAt, r.DUE_AT AS dueAt,
              r.ASSIGNED_EMAILS AS assigned, r.ROUTED_DOCUMENT_NUMBER AS routedDocument,
              COALESCE(r.DECISION_KEY, '') AS decisionKey,
              e.FROM_ADDRESS AS fromAddress, e.TO_ADDRESSES AS toAddresses, e.CC_ADDRESSES AS ccAddresses,
              e.SUBJECT AS subject, e.BODY_TEXT AS bodyText, e.RECEIVED_AT AS sentAt
       FROM PAM_WF_PAYMENT_REQUEST r
       JOIN PAM_EMAIL_RECEIVED e ON e.ID = r.EMAIL_RECEIVED_ID
       WHERE r.ID = ?`
    )
    .get(requestId) as unknown as
    | {
        ref: string | null;
        receivedAt: string;
        dueAt: string | null;
        assigned: string | null;
        routedDocument: string | null;
        decisionKey: string;
        fromAddress: string;
        toAddresses: string;
        ccAddresses: string;
        subject: string;
        bodyText: string;
        sentAt: string;
      }
    | undefined;
  if (!row) throw new Error('Payment request not found.');

  const paymentRequestId = row.ref ?? '';
  const documentNumber = input.documentNumber.trim();
  const owners = uniqueEmails(input.owners);
  const routable = input.grantNumber !== null && owners.length > 0;
  const nowIso = now.toISOString();
  // ST-008 (PF-02) / AB#ST-006: the due time is 8:00 PM ET on the 3rd or 4th business day after receipt; kept once it is set.
  const dueAt = row.dueAt ?? calculateDueTime(new Date(row.receivedAt)).toISOString();
  // ST-008 AC1 (N-01): a routed request sends assignment emails, so the view and decision links must be valid first.
  if (routable) assertAssignmentEmailSettings(settings);
  // AC3 (FR-MPA-02): without a grant or owner the dead-letter email is the required notice, so its mailbox must be set.
  if (!routable && settings.deadLetterMailbox === '') {
    throw new Error('MPA dead-letter mailbox is not configured.');
  }
  // ST-009 AC1 (N-03): the dead-letter email carries <PAM_SUPPORT_MAILBOX>, so it must be configured before the status changes.
  if (!routable && settings.supportMailbox === '') {
    throw new Error('PAM support mailbox is not configured.');
  }

  // AB#ST-029, criterion 2: a Needs Routing request that matches a grant with owners returns to Open; without a match
  // it stays Needs Routing. Only a stored status is written (criterion 1). Both values are stored statuses
  // (paymentRequestAlerts.ts STORED_REQUEST_STATUSES), so they are written as literals here; paymentRequestAlerts is not
  // imported at runtime because it would break the CommonJS-compiled routing test loader.
  const status: 'Open' | 'Needs Routing' = routable ? 'Open' : 'Needs Routing';
  db.prepare(
    'UPDATE PAM_WF_PAYMENT_REQUEST SET STATUS = ?, ASSIGNED_EMAILS = ?, ROUTED_DOCUMENT_NUMBER = ?, DUE_AT = ? WHERE ID = ?'
  ).run(
    status,
    routable ? joinAssignedEmails(owners) : '',
    documentNumber,
    dueAt,
    requestId
  );

  // ST-001 AC2 / ST-008 N-01 / ST-009 N-03: the attachments of the original PMS email kept with this request.
  const attachments = db
    .prepare(
      `SELECT a.FILE_NAME AS filename, a.CONTENT_TYPE AS contentType, a.CONTENT AS content
       FROM PAM_WF_PAYMENT_REQUEST_ATTACHMENT l
       JOIN PAM_EMAIL_RECEIVED_ATTACHMENT a ON a.ID = l.EMAIL_RECEIVED_ATTACHMENT_ID
       WHERE l.REQUEST_ID = ?
       ORDER BY a.ID`
    )
    .all(requestId) as unknown as { filename: string; contentType: string; content: Uint8Array }[];
  const originalEmail = {
    from: row.fromAddress,
    sent: row.sentAt,
    to: row.toAddresses,
    cc: row.ccAddresses,
    subject: row.subject,
    text: row.bodyText,
  };

  if (!routable) {
    // ST-009 AC1 (N-03): dead-letter email with the N-03 body and the original email. It goes to the mailbox in
    // pam.mpa.deadLetterMailbox; AB#ST-026, criterion 1 (FR-MPA-16): in test mode only to the test list (mailTargets).
    const original: DeadLetterOriginal = { ...originalEmail, attachments };
    const targets = mailTargets([settings.deadLetterMailbox], settings);
    const emails = targets.map((to) => buildDeadLetterEmail(paymentRequestId, settings, to, original));
    return { status: 'Needs Routing', recipients: [], emails };
  }

  // ST-012 criterion 5 / AB#ST-009, criterion 1: the routing is stored with its actor ("System" for automatic routing).
  db.prepare('INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR) VALUES (?, ?, ?, ?)').run(
    requestId,
    'Request is Routed',
    nowIso,
    actor.trim() || 'System'
  );

  const recipients = selectAssignmentRecipients(
    { owners: parseAssignedEmails(row.assigned), documentNumber: row.routedDocument ?? '' },
    { owners, documentNumber }
  );
  const details: AssignmentEmailDetails = {
    paymentRequestId,
    decisionKey: row.decisionKey,
    // AB#ST-044, criterion 2: the received date shown is the Eastern calendar date of the stored UTC instant.
    receivedDate: dayKey(row.receivedAt) ?? row.receivedAt.slice(0, 10),
    // AB#ST-006: the due date shown is the Eastern calendar date of the 8:00 PM ET due time.
    dueDate: etDateString(new Date(dueAt)),
    grantNumber: input.grantNumber ?? '',
    documentNumber,
    recipientName: input.recipientName,
    requestedAmount: input.requestedAmount,
    original: originalEmail,
    attachments,
  };
  // N-01: no email when there is nobody new to notify; otherwise one email per target (the test list in test mode).
  const targets = recipients.length === 0 ? [] : mailTargets(recipients, settings);
  return {
    status: 'Open',
    recipients,
    emails: targets.map((to) => buildAssignmentEmail(details, to, settings)),
  };
}

// Sends the emails built by routePaymentRequest, in order, through the mailer.
// AB#ST-010, criterion 1 (NFR-AUD-02): onSent runs after each email is sent, before the next one, so every email that
// went out can be logged even when a later send fails.
export async function sendRoutingEmails(
  emails: readonly OutgoingEmail[],
  mailer: Mailer,
  onSent?: (email: OutgoingEmail) => void
): Promise<void> {
  for (const email of emails) {
    await mailer(email);
    onSent?.(email);
  }
}
