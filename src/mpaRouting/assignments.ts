import { emailTestRecipientsRaw, isEmailTestModeSwitchOn, isTestModeEnabled } from '../featureFlags';
import { etDateString } from './dueTime';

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
export function isPrimaryAssignment(roles: string | null | undefined): boolean {
  return parseRoles(roles).some((r) => PRIMARY_ASSIGNMENT_ROLES.includes(r) || PRIMARY_ROLE_CODES.includes(r));
}

// Calendar day (YYYY-MM-DD) of a date value, or null when there is none.
// AB#ST-044, criterion 2: a business rule compares calendar days on the US Eastern date, not the UTC date.
// A yyyy-mm-dd value is used as written; a date-time (stored in UTC, or with no zone read as UTC) is converted to its Eastern date.
export function dayKey(d: string | Date | null | undefined): string | null {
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
export function isActiveAssignment(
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
