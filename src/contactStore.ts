import { DatabaseSync } from 'node:sqlite';
import type { PmsFinancialLine } from './financialSummary';

// AB#ST-002 (BR-MPA-05, BR-MPA-70) and AB#ST-017 (BR-GEN-07): the decided-request, payment request alert and role sort
// rules used by this store. They are kept here, not imported from paymentRequestAlerts.ts and gridColumns.ts, because
// the tests load this module directly and its relative imports must not need a file extension. Keep these in step with
// those modules.
const PMT_REQ_TAGS = {
  needsRouting: 'PmtReq Needs Routing',
  overdue: 'PmtReq Overdue',
  dueSoon: 'PmtReq Due Soon',
  pending: 'PmtReq Pending',
} as const;

const DECIDED_STATUSES: readonly string[] = ['Approved', 'Rejected', 'Cancelled', 'Return of Funds'];

// AB#ST-002, criterion 1 (BR-MPA-05): decided = a recorded decision, or a decided status (case and spaces ignored).
function isDecidedRequest(input: { status: string; decision: string }): boolean {
  if (input.decision.trim() !== '') return true;
  const status = input.status.trim().toLowerCase();
  return DECIDED_STATUSES.some((s) => s.toLowerCase() === status);
}

// BR-MPA-04 "Due Soon": the window ends at the same clock time on the next business day (Monday to Friday).
function dueSoonWindowEnd(now: Date): Date {
  const d = new Date(now.getTime());
  do {
    d.setUTCDate(d.getUTCDate() + 1);
  } while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return d;
}

// AB#ST-025, criteria 1-5 (BR-MPA-70): alert tags of one payment request; decided requests get none.
function paymentRequestAlertTags(input: { status: string; decision: string; dueAt: string }, now: Date): string[] {
  const status = input.status.trim();
  if (input.decision.trim() !== '' || DECIDED_STATUSES.includes(status)) return [];
  const tags: string[] = [];
  if (status === 'Needs Routing') tags.push(PMT_REQ_TAGS.needsRouting);
  const dueText = input.dueAt.trim();
  const due = dueText === '' ? Number.NaN : Date.parse(dueText);
  const nowMs = now.getTime();
  if (!Number.isNaN(due)) {
    if (due < nowMs) tags.push(PMT_REQ_TAGS.overdue);
    if (due > nowMs) tags.push(due < dueSoonWindowEnd(now).getTime() ? PMT_REQ_TAGS.dueSoon : PMT_REQ_TAGS.pending);
  }
  return tags;
}

// AB#ST-017, BR-GEN-07: the sort rank of a role (GMS 1, GMO 2, PO 3, PAO 4, ADO/AO 5, PI/PD 6, others 7).
const ROLE_SORT_RANK: ReadonlyMap<string, number> = new Map([
  ['GMS', 1],
  ['GMO', 2],
  ['PO', 3],
  ['PAO', 4],
  ['ADO', 5],
  ['AO', 5],
  ['PI/PD', 6],
]);

function roleSortOrder(role: string): number {
  return ROLE_SORT_RANK.get(role) ?? 7;
}

export interface Contact {
  id: number;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface ContactInput {
  name: string;
  email: string;
}

// Combined name -> first word is the first name, the rest is the last name.
export function splitName(full: string): { firstName: string; lastName: string } {
  const t = full.trim();
  const i = t.search(/\s/);
  if (i < 0) return { firstName: t, lastName: '' };
  return { firstName: t.slice(0, i), lastName: t.slice(i).trim().replace(/\s+/g, ' ') };
}

// Server-side validation; returns an error message or null.
export function validateContact(input: ContactInput): string | null {
  const name = input.name.trim();
  const email = input.email.trim();
  if (name.length === 0 || name.length > 200) return 'Enter a name of up to 200 characters.';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Enter a valid email address.';
  }
  return null;
}

// Dates are ISO strings (YYYY-MM-DD, optionally with a time part) or Date objects; compared by day.
function dayKey(d: string | Date | null | undefined): string | null {
  if (d === null || d === undefined || d === '') return null;
  if (d instanceof Date) return isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
  return d.trim().slice(0, 10) || null;
}

// ST-023 / BR-ASG-01: active when flagged active and
// (start <= today and (no end or end >= today)) or (no start and end >= today).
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

export type AssignmentStatus = 'Upcoming' | 'Expired' | 'Active';
export const ASSIGNMENT_STATUS_COLORS: Record<AssignmentStatus, string> = {
  Active: '#82C272',
  Upcoming: '#005FAA',
  Expired: '#9D9D9D',
};

// ST-024 / BR-ASG-02: Upcoming if start > today and grant not CLOSED; Expired if end < today or grant CLOSED; else Active.
export function assignmentStatus(
  a: { startDate?: string | Date | null; endDate?: string | Date | null },
  grantStatus: string,
  today: string | Date = new Date()
): AssignmentStatus {
  const t = dayKey(today);
  const start = dayKey(a.startDate);
  const end = dayKey(a.endDate);
  const closed = grantStatus.trim().toUpperCase() === 'CLOSED';
  if (closed || (t !== null && end !== null && end < t)) return 'Expired';
  if (t !== null && start !== null && start > t) return 'Upcoming';
  return 'Active';
}

// ST-025 / BR-ASG-03, criterion 1: roles that make an assignment primary.
export const PRIMARY_ASSIGNMENT_ROLES = [
  'GMS Assignment',
  'GMO Assignment',
  'PO Assignment',
  'PAO Assignment',
  'Grant PI/PD',
  'Grant ADO',
] as const;

// Roles may be a list or a comma-separated string (a contact can hold several roles on a grant).
export function parseRoles(roles: string | readonly string[] | null | undefined): string[] {
  if (roles === null || roles === undefined) return [];
  const list = typeof roles === 'string' ? roles.split(',') : roles;
  return list.map((r) => r.trim()).filter((r) => r !== '');
}

// ST-025 criterion 2: multiple roles on one grant are stored comma-separated.
export function joinRoles(roles: string | readonly string[] | null | undefined): string {
  return parseRoles(roles).join(',');
}

// Reads: one stored row with comma-separated roles becomes one entry per role (empty role kept as is).
function expandRoles<T extends { role: string }>(rows: T[]): T[] {
  return rows.flatMap((r) => {
    const list = parseRoles(r.role);
    return list.length <= 1 ? [{ ...r, role: list[0] ?? '' }] : list.map((role) => ({ ...r, role }));
  });
}

// ST-025 criterion 1: primary if any held role is a primary assignment role.
export function isPrimaryAssignment(a: { role?: string | readonly string[] | null; roles?: string | readonly string[] | null } | string | readonly string[] | null | undefined): boolean {
  const src = a !== null && typeof a === 'object' && !Array.isArray(a) ? ((a as { role?: unknown; roles?: unknown }).roles ?? (a as { role?: unknown }).role) : a;
  return parseRoles(src as string | readonly string[] | null | undefined).some(
    (r) => (PRIMARY_ASSIGNMENT_ROLES as readonly string[]).includes(r) || PRIMARY_ROLE_CODES.includes(r)
  );
}

// Stored role values (GRANT_ROLES codes, plus ADO) of the primary assignment roles.
const PRIMARY_ROLE_CODES: readonly string[] = ['GMS', 'GMO', 'PO', 'PAO', 'PI/PD', 'AO', 'ADO'];

export interface ExistingContact {
  name: string;
  email: string;
  phone: string;
  source: string;
}

export interface RecipientContactInput {
  name: string;
  organization: string;
  jobTitle: string;
  department: string;
  email: string;
  phone: string;
  roles: string[];
  portalAccess: boolean;
  comment: string;
}

export interface EditContactInput {
  name: string;
  phone: string;
  jobTitle: string;
  department: string;
  portalAccess: boolean;
  comment: string;
  // Recipient roles (RECIPIENT_CONTACT_ROLES); when omitted, roles are left unchanged.
  roles?: string[];
  // Organization (recipient name or UEI); when omitted it is left unchanged.
  organization?: string;
}

export interface EditableContact extends EditContactInput {
  organization: string;
  pamCreated: boolean;
  email: string;
  roles: string[];
}

// Roles offered for recipient contacts (same set the By Contact view treats as recipient-side).
export const RECIPIENT_CONTACT_ROLES = ['AO', 'PI/PD'] as const;

export const EMAIL_PATTERN = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

// ST-037 AC7: 10 digits with an optional extension; returns "(123) 111-2222 EXT. 1234", or null when invalid.
export function formatPhone(raw: string): string | null {
  if (raw.length > 50) return null;
  const m = /^\(?(\d{3})\)?[\s.-]*(\d{3})[\s.-]*(\d{4})(?:\s*(?:ext\.?|x)\s*(\d+))?$/i.exec(raw.trim());
  if (!m) return null;
  return `(${m[1]}) ${m[2]}-${m[3]}${m[4] ? ` EXT. ${m[4]}` : ''}`;
}

// ST-007 AC5: server-side validation; returns messages keyed by field.
export function validateRecipientContact(i: RecipientContactInput): Record<string, string> {
  const e: Record<string, string> = {};
  const name = i.name.trim();
  // Email is checked as submitted (no trimming) so surrounding whitespace is rejected.
  const email = i.email;
  // ST-037 VAL-15 (AC1, AC2): required; letters, spaces, hyphen, apostrophe, period.
  if (name === '') e.name = 'A value is required';
  else if (name.length > 200 || !/^[\p{L} '.-]+$/u.test(name)) e.name = 'Enter a valid name';
  // ST-037 VAL-16 (AC3)
  if (i.organization.trim() === '') e.organization = 'A value is required';
  else if (i.organization.trim().length > 200) e.organization = 'Enter an organization of up to 200 characters.';
  // ST-037 VAL-17 (AC4, AC5)
  if (email.trim() === '') e.email = 'A value is required';
  else if (email.length > 255 || !EMAIL_PATTERN.test(email)) e.email = 'Email must be a valid email address';
  // ST-037 VAL-18 (AC7): optional.
  if (i.phone.trim() !== '' && formatPhone(i.phone) === null) e.phone = 'Enter a valid phone number';
  if (i.jobTitle.trim().length > 200) e.jobTitle = 'Enter a job title of up to 200 characters.';
  if (i.department.trim().length > 200) e.department = 'Enter a department of up to 200 characters.';
  if (i.comment.trim().length > 2000) e.comment = 'Enter a comment of up to 2000 characters.';
  // Roles are optional; only known values are accepted.
  if (!i.roles.every((r) => (RECIPIENT_CONTACT_ROLES as readonly string[]).includes(r))) {
    e.roles = 'Choose valid roles.';
  }
  return e;
}

export interface EmailTemplate {
  id: number;
  name: string;
  subject: string;
  body: string;
}

// AB#ST-015 (FR-ADM-03): one email template as the Email templates admin screen shows it (its on/off state included).
export interface AdminEmailTemplate {
  id: number;
  name: string;
  alertType: string;
  subject: string;
  // The stored template text (read-only on this screen; shown so the administrator can view it).
  body: string;
  active: boolean;
}

// ST-027 / BR-EML-02: GMPA_EMAIL_TEMPLATE id of Custom Email.
const CUSTOM_EMAIL_TEMPLATE_ID = 9;

export const GRANT_ROLES =['GMS', 'GMO', 'PO', 'PAO', 'AO', 'PI/PD'] as const;
export type GrantRole = (typeof GRANT_ROLES)[number];

// AB#FIX-10, criterion 5 (FR-CON-02): the grant role code of a stored role. An assignment may hold the long role name shown on the
// Assignments panel ("GMS Assignment", "Grant PI/PD"); it counts toward the same code as the short role, so its name is listed
// under that role of the grant and of the recipient.
const LONG_ROLE_CODES: Record<string, string> = {
  'GMS Assignment': 'GMS',
  'GMO Assignment': 'GMO',
  'PO Assignment': 'PO',
  'PAO Assignment': 'PAO',
  'Grant PI/PD': 'PI/PD',
};
export function grantRoleCode(role: string): string {
  return LONG_ROLE_CODES[role.trim()] ?? role;
}

export interface Assignment {
  role: string;
  name: string;
  phone: string;
  email: string;
  startDate: string;
  endDate: string;
}

// AB#PAM-10, criterion 4 (FR-GDP-10): one upcoming or expired assignment of a grant, with its Status and Source.
export interface GrantContactRow {
  role: string;
  name: string;
  phone: string;
  email: string;
  startDate: string;
  endDate: string;
  status: AssignmentStatus;
  statusColor: string;
  source: string;
}

export interface GrantRow {
  id: number;
  fain: string;
  recipient: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  // GrantSolutions module: "GMM" or "MGM".
  gsModule: string;
  // Names per role, alphabetical.
  people: Record<GrantRole, string[]>;
  // AB#ST-010, AC4 (BR-GEN-01): readable Grants Status (Open, Pending, Reopened, Closed, Unknown); empty when not loaded.
  status?: string;
  // AB#ST-010, FR-GRT-03: the stored project and budget period end dates (yyyy-mm-dd); empty when not recorded.
  projectPeriodEnd?: string;
  budgetPeriodEnd?: string;
  // AB#ST-014, FR-GDP-03 (Grant Summary card): all empty when not recorded.
  // Funding Opportunity Number and the overall project period start (yyyy-mm-dd).
  fundingOpportunityNumber?: string;
  projectPeriodStart?: string;
  // The current document number and its PMS budget period (start and end, yyyy-mm-dd).
  currentDocumentNumber?: string;
  currentBudgetStart?: string;
  currentBudgetEnd?: string;
}

export interface AssignedGrantRow {
  id: number;
  fain: string;
  recipient: string;
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  gmo: string;
  alerts: string[];
  // AB#ST-004, BR-MET-05: the earliest start day (yyyy-mm-dd) of each active alert that has one, keyed by alert.
  alertSince?: Record<string, string>;
  budgetPeriodEnd: string;
  projectPeriodEnd: string;
  noteTags: string[];
}

export interface PaymentRequestRow {
  id: number;
  requestNumber: string;
  alert: string;
  // AB#ST-025 / BR-MPA-70: computed alert tags (PmtReq ...) of an undecided request; empty when none.
  alertTags?: string[];
  fain: string;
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
}

// ST-012: a PAM_EMAIL_RECEIVED row as read for a payment request.
type ReceivedEmailRow = Omit<PaymentRequestEmail, 'key' | 'direction' | 'senderName' | 'templateType'> & { id: number };

const toReceivedEmail = ({ id, ...r }: ReceivedEmailRow): PaymentRequestEmail => ({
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
interface PaymentWorkflowRow {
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
interface PaymentGrantRef {
  grantId: number;
  fain: string;
  recipient: string;
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  gsModule: string;
}

// Trimmed, non-empty values without repeats, in their first-seen order.
function uniqueText(values: readonly string[]): string[] {
  return [...new Set(values.map((v) => v.trim()).filter((v) => v !== ''))];
}

// AB#ST-012, FR-GRID-02: a filter takes one text value, or the list of values selected in its multi-select.
export type FilterValue = string | string[];

// The selected values of one filter, trimmed, without blank entries. A single string is read as one value.
export function filterValues(v: FilterValue | undefined): string[] {
  const list = Array.isArray(v) ? v : v === undefined ? [] : [v];
  return list.map((x) => x.trim()).filter((x) => x !== '');
}

// AB#ST-012, criteria 1-2: a multi-select filter matches a field equal to any selected value (OR within the filter; the
// callers combine the filters with AND). A single text value keeps the contains match of the text filters.
function filterMatches(field: string, v: FilterValue | undefined): boolean {
  if (Array.isArray(v)) {
    const wanted = filterValues(v).map((x) => x.toLowerCase());
    return wanted.length === 0 || wanted.includes(field.trim().toLowerCase());
  }
  return !v || field.toLowerCase().includes(v.trim().toLowerCase());
}

// AB#ST-012, criterion 1 (Grants Status): the status values of the Grants filter. A missing (blank) status is Unknown.
export const GRANT_STATUS_OPTIONS: readonly string[] = ['Open', 'Pending', 'Reopened', 'Unknown', 'Closed'];
// AB#ST-012, criterion 1: the Grants Status values a Grants page starts with (Closed is not among them).
export const GRANT_STATUS_DEFAULTS: readonly string[] = ['Open', 'Pending', 'Reopened', 'Unknown'];

// AB#ST-015, criterion 1 (NFR-PRF-02): the stored values (lower-case, trimmed) that grantStatusValue reads as each readable
// status, for the status filter in SQL. Unknown is every stored value not listed here (see grantWhere).
const GRANT_STATUS_STORED_VALUES: Record<string, string[]> = {
  open: ['o', 'open'],
  pending: ['p', 'pending'],
  reopened: ['r', 'reopened'],
  closed: ['c', 'closed'],
};
const KNOWN_STORED_STATUS_VALUES: string[] = Object.values(GRANT_STATUS_STORED_VALUES).flat();

// AB#ST-010, BR-GEN-01 (criterion 4 / AC4): PMS status codes and their readable status (O Open, P Pending, R Reopened, C Closed).
const PMS_STATUS_CODES: ReadonlyMap<string, string> = new Map([
  ['o', 'Open'],
  ['p', 'Pending'],
  ['r', 'Reopened'],
  ['c', 'Closed'],
]);

// AB#ST-012, criterion 1 / AB#ST-010, AC4 (BR-GEN-01): the readable Grants Status of a stored status (case-insensitive). A PMS
// code (O, P, R, C) or a readable status name gives that status. Blank or any other value is Unknown.
export function grantStatusValue(status: string | null | undefined): string {
  const s = (status ?? '').trim().toLowerCase();
  return PMS_STATUS_CODES.get(s) ?? GRANT_STATUS_OPTIONS.find((o) => o.toLowerCase() === s) ?? 'Unknown';
}

// AB#ST-039, criterion 1 (TR-ARC-03): one page of a grid query (SQL LIMIT and OFFSET) and the total number of rows.
export interface GridPage {
  limit: number;
  offset: number;
}

export interface PagedRows<T> {
  rows: T[];
  total: number;
}

const MAX_GRID_PAGE_SIZE = 500;
const DEFAULT_GRID_PAGE_SIZE = 50;

// AB#ST-039, criterion 1: page size limited to 1..500 rows and offset to 0 or more; non-numeric values fall back to the defaults.
function normalizePage(page: GridPage): { limit: number; offset: number } {
  const limit = Number.isFinite(page.limit)
    ? Math.min(MAX_GRID_PAGE_SIZE, Math.max(1, Math.trunc(page.limit)))
    : DEFAULT_GRID_PAGE_SIZE;
  const offset = Number.isFinite(page.offset) ? Math.max(0, Math.trunc(page.offset)) : 0;
  return { limit, offset };
}

export interface GrantFilters {
  portfolio?: FilterValue;
  region?: FilterValue;
  grantProgram?: FilterValue;
  programOffice?: FilterValue;
  // AB#ST-010, AC5 (FR-GRT-03): Recipient and GMM/MGM (GrantSolutions module) multi-selects.
  recipient?: FilterValue;
  gsModule?: FilterValue;
  // AB#ST-010, AC5 (FR-GRT-03): Project End Date (yyyy-mm-dd values) and Alert (active alert types) multi-selects.
  projectEnd?: FilterValue;
  alert?: FilterValue;
  // AB#ST-012, criterion 1: Grants Status values. Not given (undefined): the page defaults, so Closed grants are left out.
  // An empty selection (e.g. the user deselected every status) applies no status restriction.
  status?: FilterValue;
  gms?: FilterValue;
  gmo?: FilterValue;
  po?: FilterValue;
  pao?: FilterValue;
  // AB#ST-018, AC2 (FR-UI-06, 07-grants.md): NOTE TAG and TASK STATUS filters of the Grants page (the Filters form shows them).
  noteTag?: FilterValue;
  taskStatus?: FilterValue;
  ao?: FilterValue;
  pipd?: FilterValue;
  // AB#ST-012, FR-GRID-02: Recipients filters (the grant's recipient State/Territory and Business Type).
  recipientState?: FilterValue;
  businessType?: FilterValue;
  // AB#PAM-10, criterion 2-3 (Recipient Detail): the grants of one recipient name (exact match) and, when given, of one UEI
  // (exact match; '' matches the grants that carry no UEI). Undefined leaves the filter out.
  exactRecipient?: string;
  exactUei?: string;
}

export interface RecipientFilters {
  recipient?: FilterValue;
  portfolio?: FilterValue;
  region?: FilterValue;
  grantProgram?: FilterValue;
  programOffice?: FilterValue;
  // AB#ST-012, FR-GRID-02: State/Territory and Business Type multi-selects.
  recipientState?: FilterValue;
  businessType?: FilterValue;
}

export interface RecipientRow {
  name: string;
  activeGrants: number;
  people: Record<GrantRole, string[]>;
  grants: GrantRow[];
}

// AB#PAM-10, criterion 4 (FR-REC-04): one contact of a recipient on the Recipient Detail Contacts tab.
export interface RecipientContactSummary {
  name: string;
  email: string;
  // The contact's roles on the recipient's grants (role codes, in role order).
  roles: string[];
  // The number of the recipient's grants that are not CLOSED and that carry the contact.
  activeGrants: number;
}

// AB#ST-024, FR-REC-02: one grant as the Recipients grid reads it (closed grants included, for the counts).
export interface RecipientGridGrant {
  id: number;
  recipient: string;
  recipientState: string;
  businessType: string;
  uei: string;
  ueiExpirationDate: string;
  // Readable Grants Status (grantStatusValue): "Closed" for a CLOSED grant.
  status: string;
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  // Active alert types of the grant.
  alerts: string[];
}

// AB#PAM-10, round 4 (FR-REC-02, NFR-PRF): one row of the Recipients grid as the database groups it: a recipient name with its
// UEI (a grant with no name is a row of its own, with an empty name). Display text and days to expiration are made by the caller.
export interface RecipientGridGroup {
  name: string;
  uei: string;
  recipientState: string;
  businessType: string;
  expiration: string;
  activeGrants: number;
  closedGrants: number;
  // The distinct active alerts of the group's grants (unsorted).
  alerts: string[];
}

export type ContactType = 'Grantor' | 'Recipient';
// Assumption: recipient-side roles; all other roles are grantor staff.
const RECIPIENT_ROLES: string[] = ['AO', 'PI/PD'];

export interface ContactFilters {
  portfolio?: string;
  region?: string;
  grantProgram?: string;
  programOffice?: string;
  contactType?: string;
  recipient?: string;
  organization?: string;
  source?: string;
}

export interface ContactRow {
  name: string;
  phone: string;
  email: string;
  jobTitle: string;
  contactType: ContactType;
  organization: string;
  source: string;
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  recipient: string;
  status: AssignmentStatus;
  statusColor: string;
}

export interface ContactStats {
  totalGrantorContacts: number;
  totalRecipientContacts: number;
  averageContactsPerRecipient: number;
}

export interface ByContactResult {
  rows: ContactRow[];
  stats: ContactStats;
  sourceBreakdown: { source: string; count: number }[];
}

export interface ContactDetailAssignment {
  role: string;
  fain: string;
  projectPeriod: string;
  pmsStatus: string;
  startDate: string;
  endDate: string;
  status: string;
  statusColor: string;
  source: string;
}

export interface ContactDetail {
  name: string;
  email: string;
  phone: string;
  jobTitle: string;
  recipients: string[];
  departments: string[];
  sources: string[];
  lastUpdated: string;
  assignments: ContactDetailAssignment[];
  grantAssociations: { fain: string; role: string; projectPeriod: string; pmsStatus: string }[];
}

// ST-002 AC4: alphabetical within a role; AC3: ordered GMS, GMO, PO, PAO, AO, PI/PD.
// AB#ST-017, BR-GEN-07 / AC4: the shared role sort order (roleSortOrder: ADO/AO share rank 5, others last).
export function sortAssignments(list: Assignment[]): Assignment[] {
  return [...list].sort(
    (a, b) => roleSortOrder(a.role) - roleSortOrder(b.role) || a.name.localeCompare(b.name)
  );
}

// AB#ST-003, criterion 1 (FR-HOME-03, BR-MET-04): the look-back of the Grant Progress tiles, in days.
export const GRANT_PROGRESS_DAYS = 30;

// AB#ST-003, criterion 1: the four Grant Progress tile counts on Home.
export interface GrantProgressCounts {
  paasCompleted: number;
  nccsCompleted: number;
  sf425Completed: number;
  ueisRenewed: number;
}

// AB#ST-018, FR-GDP-07: one SF-425 report of a grant as shown on the Grant Information grid.
export interface FfrReportView {
  documentNumber: string;
  reportingPeriod: string;
  frequency: string;
  dueDate: string;
  submitted: boolean;
  submitDate: string;
  agencyReviewDate: string;
  status: string;
  // AB#PAM-11, criterion 1 (FR-RPT-04): the received date, review status, reviewer, days in review (null when not recorded)
  // and compliance status of the report, as recorded (empty when not recorded).
  receivedDate: string;
  reviewStatus: string;
  reviewer: string;
  daysInReview: number | null;
  complianceStatus: string;
  // Active alerts recorded on the report's document number.
  alerts: string[];
}

// AB#ST-019, FR-GDP-08: one Post-Award Amendment (PAA) of a grant as stored (grant_paa); alerts are the active alerts
// recorded on its application number.
export interface PostAwardAmendmentRecord {
  id: number;
  applicationNumber: string;
  paaType: string;
  dateReceived: string;
  status: string;
  substatus: string;
  alerts: string[];
}

// AB#ST-020, FR-GDP-09: one Non-Competing Continuation (NCC) of a grant as stored (grant_ncc); alerts are the active alerts
// recorded on its application number.
export interface NonCompetingContinuationRecord {
  id: number;
  applicationNumber: string;
  dateReceived: string;
  status: string;
  substatus: string;
  alerts: string[];
}

// AB#ST-016, criterion 3: a grant history event with the id of its sent email (0 when none).
export interface GrantActivityEntry extends EventLogEntry {
  emailId: number;
}

// AB#PAM-10, criterion 1 (FR-GDP-02): one PAM note of a grant as stored (grant_note).
export interface GrantNoteRecord {
  id: number;
  tag: string;
  text: string;
  createdBy: string;
  createdAt: string;
}

// AB#ST-016, criterion 3: one sent email as shown by the "View Email" page.
export interface SentEmailDetail {
  id: number;
  senderName: string;
  senderEmail: string;
  toAddresses: string;
  ccAddresses: string;
  subject: string;
  body: string;
  templateType: string;
  sentAt: string;
}

// AB#ST-011, criterion 1 (FR-MGT-08, BR-MPA-12): 'grantProgram' is the record type of a grant program's event history
// (record id = the grant program name); the Payment Review Inbox changes are written there.
export const EVENT_RECORD_TYPES = ['grant', 'recipient', 'paymentRequest', 'grantProgram'] as const;
export type EventRecordType = (typeof EVENT_RECORD_TYPES)[number];

export interface EventLogEntry {
  recordType: EventRecordType;
  recordId: string;
  eventTypeId: number;
  eventType: string;
  user: string;
  // ST-012 AC5: name of the field a change is about (empty for events that change no field).
  field?: string;
  oldValue: string;
  newValue: string;
  comment: string;
  createdAt: string;
}

// Event type ids follow the GMPA_EVENT_TYPE order in FR-HIS-01 (Add/Edit/Delete Note = 1-3, Sent Email = 4).
export const EVENT_TYPE_ADD_NOTE = 1;
export const EVENT_TYPE_SENT_EMAIL = 4;
export const EVENT_TYPE_EDIT_GMS = 6;
export const EVENT_TYPE_EDIT_GMO = 7;
// AB#ST-027, criterion 1 (FR-REC-05): UEI events on a grant (shown in the Recipient History).
export const EVENT_TYPE_UEI_DATA_PULLED = 19;
export const EVENT_TYPE_UEI_EXPIRATION_CHANGED = 20;
export const EVENT_TYPE_UEI_EXPIRED = 22;
// AB#ST-011, criterion 1 (AC4): dedicated event type ids of the grant program event history (record type 'grantProgram').
// They are not part of GMPA_EVENT_TYPE (1-3 are the Add/Edit/Delete Note types), so inbox events are never read as notes.
export const EVENT_TYPE_INBOX_CREATED = 101;
export const EVENT_TYPE_INBOX_MODIFIED = 102;
// Grant records in the event log are keyed "g-<id>"; ids written as the bare number are still read.
export const grantRecordId = (id: number): string => `g-${id}`;

// ST-017 AC2: pam.history.excludedGrantEvents and pam.history.excludedRecipientEvents.
export const EXCLUDED_GRANT_EVENTS: readonly number[] = [1, 2, 3, 13];
export const EXCLUDED_RECIPIENT_EVENTS: readonly number[] = [1, 2, 3, 6, 7, 9];

// AB#ST-010, criterion 1 (FR-GEN-09): the grouping values of a Grant Program, Program Office or Portfolio record.
// Column names come from this fixed map, never from input; the value itself is a bound parameter.
export type GroupRecordKind = 'grantProgram' | 'programOffice' | 'portfolio';
const GROUP_RECORD_COLUMNS: Record<GroupRecordKind, string> = {
  grantProgram: 'grant_program',
  programOffice: 'program_office',
  portfolio: 'portfolio',
};

// AB#ST-020, FR-FLT-02: the Grants filter fields a saved filter can set.
const SAVED_FILTER_FIELDS: (keyof GrantFilters)[] = ['portfolio', 'region', 'grantProgram', 'programOffice', 'recipient', 'gsModule', 'status', 'gms', 'gmo', 'po', 'pao', 'ao', 'pipd', 'projectEnd', 'alert'];

// AB#ST-019, criterion 2: the grid id of the Grants grid's saved filters (PAM_USER_SAVED_FILTER.GRID_ID).
export const GRANTS_SAVED_FILTER_GRID = 'grants';

// AB#ST-020, criterion 1: the filter values of a stored saved filter (JSON by field name). Unknown fields and blank values
// are dropped; a value that is not valid JSON sets no filter.
function parseSavedFilterValues(raw: string): GrantFilters {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return {};
  }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return {};
  // The saved values are lists of strings per field (multi-select filters), so the result is built as a plain map first.
  const out: Record<string, string[]> = {};
  for (const k of SAVED_FILTER_FIELDS) {
    const v = (data as Record<string, unknown>)[k];
    if (!Array.isArray(v)) continue;
    const values = v
      .filter((x): x is string => typeof x === 'string')
      .map((x) => x.slice(0, 100))
      .filter((x) => x.trim() !== '')
      .slice(0, 100);
    if (values.length > 0) out[k] = values;
  }
  return out as unknown as GrantFilters;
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

// AB#ST-041, TR-DAT-03: the rows one grant joins to, as read by ContactStore.readGrantRelationshipRows.
export interface GrantRelationshipRows {
  grant: {
    id: number;
    fain: string;
    recipient: string;
    uei: string;
    grantProgram: string;
    programOffice: string;
    portfolio: string;
  };
  // Grant -> PMS summary (GRANT_PK).
  pmsSummary: { documentNumber: string; budgetStart: string; budgetEnd: string }[];
  // PMS summary -> PMS line items (GRANT_DOCNUMBER).
  pmsLines: {
    documentNumber: string;
    documentStatus: string;
    pmsStatus: string;
    fy: string;
    can: string;
    authorized: number;
    charged: number;
    disbursed: number;
  }[];
  // Grant -> SF-425 reports (GRANT_PK).
  sf425Reports: { id: number; documentNumber: string; reportingPeriod: string; dueDate: string; submitted: number; status: string }[];
  // Grant -> applications (GRANT_PK): post-award amendments (PAA) and non-competing continuations (NCC).
  applications: { type: 'PAA' | 'NCC'; applicationNumber: string }[];
  // Grant -> recipient registration (UEI): every grant that carries the same UEI.
  recipientRegistrations: { grantId: number; fain: string; ueiExpirationDate: string; ueiRegistrationStatus: string }[];
  // Grant -> assignments (GRANT_PK); contactId is the CONTACT_PK of the contact with the assignment's email, null when none.
  assignments: { id: number; role: string; name: string; email: string; startDate: string; endDate: string; contactId: number | null }[];
  // Grant -> active alerts (the alert type name; the ALERT_TYPE_ID is resolved by grantRelationships.ts).
  alerts: { alertType: string; documentNumber: string }[];
  // Grant -> payment requests (GRANT_PK).
  paymentRequests: { id: number; requestNumber: string; alert: string; decision: string }[];
  // Payment request -> emails sent (Request ID).
  paymentRequestEmails: { id: number; paymentRequestRef: string; subject: string; sentAt: string }[];
  // Payment request -> history events (Request ID).
  paymentRequestHistory: { recordId: string; eventType: string; createdAt: string }[];
  // Grant program -> Payment Review Inbox (active emails for the grant's program).
  paymentReviewInboxEmails: string[];
}

// Contacts are saved to the PAM database (sqlite) with parameterized queries.
export class ContactStore {
  private db: DatabaseSync;
  // Database file of this store; the payment request decision opens its own handle on it (ST-017).
  readonly path: string;

  constructor(path: string) {
    this.path = path;
    this.db = new DatabaseSync(path);
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS contact (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL)'
    );
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS grant_record (id INTEGER PRIMARY KEY AUTOINCREMENT, fain TEXT NOT NULL, status TEXT NOT NULL DEFAULT \'\', region TEXT NOT NULL DEFAULT \'\', grant_program TEXT NOT NULL DEFAULT \'\', program_office TEXT NOT NULL DEFAULT \'\')'
    );
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS grant_assignment (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, role TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT \'\', email TEXT NOT NULL DEFAULT \'\', start_date TEXT NOT NULL DEFAULT \'\', end_date TEXT NOT NULL DEFAULT \'\')'
    );
    // ST-003: recipient column added for existing databases.
    const cols = this.db.prepare('PRAGMA table_info(grant_record)').all() as unknown as { name: string }[];
    if (!cols.some((c) => c.name === 'recipient')) {
      this.db.exec("ALTER TABLE grant_record ADD COLUMN recipient TEXT NOT NULL DEFAULT ''");
    }
    // ST-004: source on assignments and portfolio on grants, added for existing databases.
    const acols = this.db.prepare('PRAGMA table_info(grant_assignment)').all() as unknown as { name: string }[];
    if (!acols.some((c) => c.name === 'source')) {
      this.db.exec("ALTER TABLE grant_assignment ADD COLUMN source TEXT NOT NULL DEFAULT 'PAM'");
    }
    // ST-005: last-updated stamp on assignments (empty until a writer records it).
    if (!acols.some((c) => c.name === 'updated_at')) {
      this.db.exec("ALTER TABLE grant_assignment ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''");
    }
    const gcols =this.db.prepare('PRAGMA table_info(grant_record)').all() as unknown as { name: string }[];
    if (!gcols.some((c) => c.name === 'portfolio')) {
      this.db.exec("ALTER TABLE grant_record ADD COLUMN portfolio TEXT NOT NULL DEFAULT ''");
    }
    // ST-022: GrantSolutions module of the grant, "GMM" or "MGM".
    if (!gcols.some((c) => c.name === 'gs_module')) {
      this.db.exec("ALTER TABLE grant_record ADD COLUMN gs_module TEXT NOT NULL DEFAULT 'GMM'");
    }
    // AB#ST-007, criterion 2 (FR-GEN-07): "Last Updated" of the grant record, stamped on create (seed) and on update
    // (setGrantUei). Existing grant records are backfilled below, once grant_history exists.
    if (!gcols.some((c) => c.name === 'updated_at')) {
      this.db.exec("ALTER TABLE grant_record ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''");
    }
    // ST-007: recipient UEI, extra contact fields and per-grant history.
    if (!gcols.some((c) => c.name === 'uei')) {
      this.db.exec("ALTER TABLE grant_record ADD COLUMN uei TEXT NOT NULL DEFAULT ''");
    }
    for (const col of ['job_title', 'department', 'comment']) {
      if (!acols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE grant_assignment ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    if (!acols.some((c) => c.name === 'portal_access')) {
      this.db.exec('ALTER TABLE grant_assignment ADD COLUMN portal_access INTEGER NOT NULL DEFAULT 0');
    }
    // AB#FIX-02, criterion 3 (TR-JOB-01, AB#ST-048 criterion 3): the manual flag the nightly full refresh reads on grant_assignment
    // (a row with IS_MANUALLY_DEFINED = 1 is kept). Added for existing databases; nullable, default 0.
    if (!acols.some((c) => c.name === 'IS_MANUALLY_DEFINED')) {
      this.db.exec('ALTER TABLE grant_assignment ADD COLUMN IS_MANUALLY_DEFINED INTEGER NULL DEFAULT 0');
    }
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS grant_history (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, event TEXT NOT NULL, created_at TEXT NOT NULL)'
    );
    // AB#ST-009, criterion 1 (NFR-AUD-01): a history row of a data change keeps its user, changed field, old value and new
    // value (columns added for existing databases; empty for rows written before they existed).
    const ghcols = this.db.prepare('PRAGMA table_info(grant_history)').all() as unknown as { name: string }[];
    for (const col of ['user_name', 'field', 'old_value', 'new_value']) {
      if (!ghcols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE grant_history ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    // AB#ST-007, criterion 2: grant records that existed before updated_at was added get their last recorded change:
    // the latest grant history entry, else the latest grantor assignment edit. When neither exists the actual change
    // date is unknown, so the value stays empty (the migration time is not written in its place).
    // Only rows still empty are touched, so the stored value is kept after that.
    this.db
      .prepare(
        `UPDATE grant_record SET updated_at = COALESCE(
           (SELECT MAX(h.created_at) FROM grant_history h WHERE h.grant_id = grant_record.id),
           (SELECT MAX(a.updated_at) FROM grant_assignment a WHERE a.grant_id = grant_record.id AND a.updated_at <> ''),
           '')
         WHERE updated_at = ''`
      )
      .run();
    // Home dashboard: period end dates, PAM notes (with tag) and payment requests.
    for (const col of ['budget_period_end', 'project_period_end']) {
      if (!gcols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE grant_record ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    // AB#ST-012, FR-GRID-02: State/Territory and Business Type of the recipient (Recipients filters), added for existing databases.
    for (const col of ['recipient_state', 'business_type']) {
      if (!gcols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE grant_record ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    // AB#ST-014, FR-GDP-03: Funding Opportunity Number and the overall project period start (Grant Summary card), added for
    // existing databases; empty when not recorded.
    for (const col of ['funding_opportunity_number', 'project_period_start']) {
      if (!gcols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE grant_record ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS grant_note (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, note TEXT NOT NULL, tag TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)"
    );
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS payment_request (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, request_number TEXT NOT NULL, alert TEXT NOT NULL DEFAULT '', received_date TEXT NOT NULL DEFAULT '', due_date TEXT NOT NULL DEFAULT '')"
    );
    // ST-010 (Payment Requests Queue, Archive tab): decision columns, added for existing databases.
    const prcols = this.db.prepare('PRAGMA table_info(payment_request)').all() as unknown as { name: string }[];
    for (const col of ['decision', 'decision_by', 'decision_on']) {
      if (!prcols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE payment_request ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    // ST-008 AC1: organization of PAM-created contacts, added for existing databases.
    const ccols = this.db.prepare('PRAGMA table_info(contact)').all() as unknown as { name: string }[];
    if (!ccols.some((c) => c.name === 'organization')) {
      this.db.exec("ALTER TABLE contact ADD COLUMN organization TEXT NOT NULL DEFAULT ''");
    }
    // Separate first/last name fields; existing combined names are split once.
    for (const col of ['first_name', 'last_name']) {
      if (!ccols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE contact ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    this.backfillNames();
    // ST-008 AC3: history for contact edits, kept even when the contact has no grant.
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS contact_history (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL, event TEXT NOT NULL, created_at TEXT NOT NULL)'
    );
    // AB#ST-009, criterion 1 (NFR-AUD-01): user, changed field, old and new value of a contact change (added for existing databases).
    const chcols = this.db.prepare('PRAGMA table_info(contact_history)').all() as unknown as { name: string }[];
    for (const col of ['user_name', 'field', 'old_value', 'new_value']) {
      if (!chcols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE contact_history ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    // ST-009: email templates (GMPA_EMAIL_TEMPLATE) and the alerts they match.
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS gmpa_email_template (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, alert_type TEXT NOT NULL, subject TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1)"
    );
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS grant_alert (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, alert_type TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1)'
    );
    // ST-026 / BR-EML-01: data behind the ###...### template placeholders.
    if (!gcols.some((c) => c.name === 'uei_expiration_date')) {
      this.db.exec("ALTER TABLE grant_record ADD COLUMN uei_expiration_date TEXT NOT NULL DEFAULT ''");
    }
    const alcols = this.db.prepare('PRAGMA table_info(grant_alert)').all() as unknown as { name: string }[];
    // AB#ST-016, criterion 2 (FR-GDP-05): the recipient's EIN and UEI registration status, empty when not recorded.
    for (const col of ['recipient_ein', 'uei_registration_status']) {
      if (!gcols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE grant_record ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    // AB#ST-019, criterion 1 (BR-ALR-20): the funding type of the grant (DISCRETIONARY for a discretionary grant), used by
    // the Carryover Available alert; empty when not recorded (such a grant is not discretionary).
    if (!gcols.some((c) => c.name === 'funding_type')) {
      this.db.exec("ALTER TABLE grant_record ADD COLUMN funding_type TEXT NOT NULL DEFAULT ''");
    }
    if (!alcols.some((c) => c.name === 'document_number')) {
      this.db.exec("ALTER TABLE grant_alert ADD COLUMN document_number TEXT NOT NULL DEFAULT ''");
    }
    // AB#ST-004, BR-MET-05: the day an alert became active (yyyy-mm-dd), for "% over 30 days" on Home; empty when unknown.
    if (!alcols.some((c) => c.name === 'active_since')) {
      this.db.exec("ALTER TABLE grant_alert ADD COLUMN active_since TEXT NOT NULL DEFAULT ''");
    }
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS grant_document_budget (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, document_number TEXT NOT NULL, budget_start TEXT NOT NULL DEFAULT '', budget_end TEXT NOT NULL DEFAULT '')"
    );
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS grant_ffr_report (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, document_number TEXT NOT NULL, reporting_period TEXT NOT NULL DEFAULT '', reporting_frequency TEXT NOT NULL DEFAULT '', due_date TEXT NOT NULL DEFAULT '', submitted INTEGER NOT NULL DEFAULT 0)"
    );
    // AB#ST-018, FR-GDP-07: the Submit Date, Agency Review Date and Status of an SF-425 report, added for existing databases;
    // empty when not recorded.
    const frcols = this.db.prepare('PRAGMA table_info(grant_ffr_report)').all() as unknown as { name: string }[];
    for (const col of ['submit_date', 'agency_review_date', 'status']) {
      if (!frcols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE grant_ffr_report ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    // AB#ST-019, FR-GDP-08: the Post-Award Amendments of a grant (Grant Information grid).
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS grant_paa (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, application_number TEXT NOT NULL DEFAULT '', paa_type TEXT NOT NULL DEFAULT '', date_received TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT '', substatus TEXT NOT NULL DEFAULT '')"
    );
    // AB#ST-020, FR-GDP-09: the Non-Competing Continuations (NCCs) of a grant (Grant Information grid).
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS grant_ncc (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, application_number TEXT NOT NULL DEFAULT '', date_received TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT '', substatus TEXT NOT NULL DEFAULT '')"
    );
    // AB#ST-017, FR-GDP-06: the PMS document number lines (FCO lines) of a grant, read by the Financial Summary.
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS grant_pms_fco_line (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, document_number TEXT NOT NULL DEFAULT '', document_status TEXT NOT NULL DEFAULT '', pms_status TEXT NOT NULL DEFAULT '', fy TEXT NOT NULL DEFAULT '', can TEXT NOT NULL DEFAULT '', obligation_start TEXT NOT NULL DEFAULT '', obligation_end TEXT NOT NULL DEFAULT '', authorized REAL NOT NULL DEFAULT 0, charged REAL NOT NULL DEFAULT 0, disbursed REAL NOT NULL DEFAULT 0, expired REAL)"
    );
    // AB#PAM-11, criterion 1 (FR-GDP-03, FR-GDP-06): the grant financial fields and the current budget period, added for existing
    // databases. Amounts are NULL when not recorded; dates are yyyy-mm-dd, empty when not recorded.
    const fgcols = this.db.prepare('PRAGMA table_info(grant_record)').all() as unknown as { name: string }[];
    for (const col of ['total_award_amount', 'total_obligated', 'total_drawn_down', 'available_balance']) {
      if (!fgcols.some((c) => c.name === col)) this.db.exec(`ALTER TABLE grant_record ADD COLUMN ${col} REAL NULL`);
    }
    for (const col of ['current_budget_start', 'current_budget_end']) {
      if (!fgcols.some((c) => c.name === col)) this.db.exec(`ALTER TABLE grant_record ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
    }
    // AB#PAM-11, criterion 2 (FR-REC-03, data mapping: UPV2_GRANT_UEI): every UEI a grant has held, with its start date and the one
    // that is current. grant_record.uei stays the current UEI the pages read; the history is kept here.
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS grant_uei (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, uei TEXT NOT NULL, start_date TEXT NOT NULL DEFAULT '', is_current INTEGER NOT NULL DEFAULT 0)"
    );
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_grant_uei_grant ON grant_uei (grant_id)');
    // Existing grants with a UEI and no history get their current UEI as the one row (start date not recorded).
    this.db.exec(
      `INSERT INTO grant_uei (grant_id, uei, start_date, is_current)
       SELECT g.id, g.uei, '', 1 FROM grant_record g
        WHERE g.uei <> '' AND NOT EXISTS (SELECT 1 FROM grant_uei u WHERE u.grant_id = g.id)`
    );
    // AB#PAM-11, criterion 2: the current marker follows grant_record.uei on every insert and change of the UEI. Triggers keep it
    // in step for every writer (an empty UEI leaves no current row; a new UEI gets a row with no start date recorded, which
    // setGrantUei fills in when the UEI is changed through the app; an earlier UEI is kept, not current).
    const grantUeiSync = `
      UPDATE grant_uei SET is_current = 0 WHERE grant_id = NEW.id;
      INSERT INTO grant_uei (grant_id, uei, start_date, is_current)
        SELECT NEW.id, NEW.uei, '', 1
         WHERE NEW.uei <> '' AND NOT EXISTS (SELECT 1 FROM grant_uei WHERE grant_id = NEW.id AND uei = NEW.uei);
      UPDATE grant_uei SET is_current = 1
       WHERE NEW.uei <> '' AND id = (SELECT MIN(id) FROM grant_uei WHERE grant_id = NEW.id AND uei = NEW.uei);`;
    this.db.exec(`CREATE TRIGGER IF NOT EXISTS grant_record_uei_after_insert AFTER INSERT ON grant_record BEGIN ${grantUeiSync} END`);
    this.db.exec(
      `CREATE TRIGGER IF NOT EXISTS grant_record_uei_after_update AFTER UPDATE OF uei ON grant_record
       WHEN NEW.uei IS NOT OLD.uei BEGIN ${grantUeiSync} END`
    );
    // AB#PAM-11, criterion 1 (FR-REC-03, FR-CON-03, FR-RPT-04): the contact role, contact type (Grantor or Recipient), source system,
    // job title and active flag of a contact, added for existing databases.
    const fccols = this.db.prepare('PRAGMA table_info(contact)').all() as unknown as { name: string }[];
    for (const col of ['role', 'contact_type', 'source_system', 'job_title']) {
      if (!fccols.some((c) => c.name === col)) this.db.exec(`ALTER TABLE contact ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
    }
    if (!fccols.some((c) => c.name === 'active')) this.db.exec('ALTER TABLE contact ADD COLUMN active INTEGER NOT NULL DEFAULT 1');
    // AB#PAM-11, criterion 1 (FR-RPT-04, data mapping: UPV2_PMS_AGENCY_STATUS_FFR): the received date, review status, reviewer,
    // days in review and compliance status of an SF-425 report, added for existing databases.
    const ffcols = this.db.prepare('PRAGMA table_info(grant_ffr_report)').all() as unknown as { name: string }[];
    for (const col of ['received_date', 'review_status', 'reviewer', 'compliance_status']) {
      if (!ffcols.some((c) => c.name === col)) this.db.exec(`ALTER TABLE grant_ffr_report ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
    }
    if (!ffcols.some((c) => c.name === 'days_in_review')) this.db.exec('ALTER TABLE grant_ffr_report ADD COLUMN days_in_review INTEGER NULL');
    // ST-017 AC1: event log for grants, recipients and payment requests.
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS event_log (id INTEGER PRIMARY KEY AUTOINCREMENT, record_type TEXT NOT NULL, record_id TEXT NOT NULL, event_type_id INTEGER NOT NULL, event_type TEXT NOT NULL, user_name TEXT NOT NULL DEFAULT 'System', old_value TEXT NOT NULL DEFAULT '', new_value TEXT NOT NULL DEFAULT '', comment TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)"
    );
    // ST-012 AC5: the changed field of an event (field name, old and new value), added for existing databases.
    const evcols = this.db.prepare('PRAGMA table_info(event_log)').all() as unknown as { name: string }[];
    if (!evcols.some((c) => c.name === 'field')) {
      this.db.exec("ALTER TABLE event_log ADD COLUMN field TEXT NOT NULL DEFAULT ''");
    }
    // AB#ST-016, criterion 3 (FR-HIS-01): the sent email (PAM_EMAIL_SENT id) of a Sent Email event, 0 when none; for "View Email".
    if (!evcols.some((c) => c.name === 'email_id')) {
      this.db.exec('ALTER TABLE event_log ADD COLUMN email_id INTEGER NOT NULL DEFAULT 0');
    }
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS writeback_error_log(id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, attempt INTEGER NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL)'
    );
    // AB#ST-059, criterion 2 (TR-INT-05): Upstream writeback errors (contact and assignment changes) are logged here.
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS UPV2_ADMIN_WRITEBACK_ERROR_LOG (ID INTEGER PRIMARY KEY AUTOINCREMENT, GRANT_ID INTEGER NOT NULL, ATTEMPT INTEGER NOT NULL, MESSAGE TEXT NOT NULL, CREATED_AT TEXT NOT NULL)"
    );
    // ST-009 AC2: PAM_EMAIL_SENT log of sent emails (with template type).
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS pam_email_sent (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER, recipient TEXT NOT NULL DEFAULT '', sender_name TEXT NOT NULL, sender_email TEXT NOT NULL, to_addresses TEXT NOT NULL, cc_addresses TEXT NOT NULL DEFAULT '', bcc_addresses TEXT NOT NULL DEFAULT '', subject TEXT NOT NULL, template_type TEXT NOT NULL, test_mode INTEGER NOT NULL DEFAULT 0, sent_at TEXT NOT NULL)"
    );
    // ST-028 / BR-EML-03: the sent body is logged too (column added for existing databases).
    const ecols = this.db.prepare('PRAGMA table_info(pam_email_sent)').all() as unknown as { name: string }[];
    if (!ecols.some((c) => c.name === 'body')) {
      this.db.exec("ALTER TABLE pam_email_sent ADD COLUMN body TEXT NOT NULL DEFAULT ''");
    }
    // AB#ST-010, criterion 1 (NFR-AUD-02): the HTML part of a sent email is stored with its plain-text body (empty when none).
    if (!ecols.some((c) => c.name === 'body_html')) {
      this.db.exec("ALTER TABLE pam_email_sent ADD COLUMN body_html TEXT NOT NULL DEFAULT ''");
    }
    // ST-012 (Emails tab): the Request ID of a payment request email (routing emails), empty for other emails.
    if (!ecols.some((c) => c.name === 'payment_request_ref')) {
      this.db.exec("ALTER TABLE pam_email_sent ADD COLUMN payment_request_ref TEXT NOT NULL DEFAULT ''");
    }
    // AB#ST-016, criterion 3 (FR-HIS-01): Sent Email events written before email_id existed get the id of their sent email
    // when it can be established: the same grant, subject and template, sent within about a minute of the event (the closest
    // one is taken). Events with no such email keep 0 (no "View Email" link). Only rows still at 0 are touched.
    // AB#ST-012, criterion 1 (NFR-AUD-04): the event_log update trigger refuses every UPDATE, so it is lifted only for this
    // one-time link backfill (it runs on every start, so it cannot fail on the trigger); installLogImmutability() reinstates it.
    this.db.exec('DROP TRIGGER IF EXISTS event_log_no_update');
    this.db
      .prepare(
        `UPDATE event_log SET email_id = COALESCE((
           SELECT p.id FROM pam_email_sent p
           WHERE p.grant_id = CAST(REPLACE(event_log.record_id, 'g-', '') AS INTEGER)
             AND p.subject = event_log.new_value
             AND p.template_type = event_log.comment
             AND ABS(julianday(p.sent_at) - julianday(event_log.created_at)) < 0.001
           ORDER BY ABS(julianday(p.sent_at) - julianday(event_log.created_at)), p.id
           LIMIT 1
         ), 0)
         WHERE record_type = 'grant' AND event_type_id = ${EVENT_TYPE_SENT_EMAIL} AND email_id = 0`
      )
      .run();
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS pam_email_outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, payload TEXT NOT NULL, state TEXT NOT NULL, created_at TEXT NOT NULL)"
    );
    // AB#ST-010, criterion 1 (NFR-AUD-02): the attachments of a sent email (filename, content type and bytes), kept with its record.
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS pam_email_sent_attachment (id INTEGER PRIMARY KEY AUTOINCREMENT, email_sent_id INTEGER NOT NULL REFERENCES pam_email_sent(id), file_name TEXT NOT NULL, content_type TEXT NOT NULL DEFAULT '', size_bytes INTEGER NOT NULL DEFAULT 0, content BLOB NOT NULL)"
    );
    // AB#ST-015, criteria 2-3 (FR-GRID-05): the grid columns each user chose for a grid (PAM_USER_GRID_PREFERENCE).
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS PAM_USER_GRID_PREFERENCE (USER_EMAIL TEXT NOT NULL, GRID_ID TEXT NOT NULL, COLUMN_KEYS TEXT NOT NULL DEFAULT '', UPDATED_AT TEXT NOT NULL DEFAULT '', PRIMARY KEY (USER_EMAIL, GRID_ID))"
    );
    // AB#ST-020, FR-FLT-02 (criterion 1): the saved filters of each user (PAM_USER_SAVED_FILTER); FILTERS is JSON of the
    // filter values by field name.
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS PAM_USER_SAVED_FILTER (ID INTEGER PRIMARY KEY AUTOINCREMENT, USER_EMAIL TEXT NOT NULL, NAME TEXT NOT NULL, FILTERS TEXT NOT NULL DEFAULT '{}', CREATED_AT TEXT NOT NULL DEFAULT '')"
    );
    // AB#ST-021, FR-FLT-03: IS_DEFAULT marks the user's default saved filter (1), added for existing databases.
    const sfcols = this.db.prepare('PRAGMA table_info(PAM_USER_SAVED_FILTER)').all() as unknown as { name: string }[];
    if (!sfcols.some((c) => c.name === 'IS_DEFAULT')) {
      this.db.exec('ALTER TABLE PAM_USER_SAVED_FILTER ADD COLUMN IS_DEFAULT INTEGER NOT NULL DEFAULT 0');
    }
    // AB#ST-019, criteria 1-2: each saved filter belongs to one grid (GRID_ID) and keeps the keyword and the selected tab.
    // Existing rows were all saved from the Grants grid.
    if (!sfcols.some((c) => c.name === 'GRID_ID')) {
      this.db.exec(`ALTER TABLE PAM_USER_SAVED_FILTER ADD COLUMN GRID_ID TEXT NOT NULL DEFAULT '${GRANTS_SAVED_FILTER_GRID}'`);
    }
    if (!sfcols.some((c) => c.name === 'KEYWORD')) {
      this.db.exec("ALTER TABLE PAM_USER_SAVED_FILTER ADD COLUMN KEYWORD TEXT NOT NULL DEFAULT ''");
    }
    if (!sfcols.some((c) => c.name === 'TAB')) {
      this.db.exec("ALTER TABLE PAM_USER_SAVED_FILTER ADD COLUMN TAB TEXT NOT NULL DEFAULT ''");
    }
    // AB#ST-015, criterion 1 (NFR-PRF-02): about 42,000 to 65,000 grants and a few hundred thousand rows in the largest tables.
    // Indexes on the columns every per-grant, per-contact and history lookup filters on, so those reads do not scan whole
    // tables. Created with IF NOT EXISTS, so existing databases get them on the next start; no stored data is changed.
    this.installVolumeIndexes();
    // AB#P-01, criterion 2: the grid and workflow lookup indexes (also created with IF NOT EXISTS).
    this.installWorkflowIndexes();
    // AB#ST-012, criterion 1 (NFR-AUD-04): history and email log rows are write-once. Installed after the migrations above.
    this.installLogImmutability();
    // ST-028 / BR-EML-03, criterion 1: 'pending' rows are never audited here (send not confirmed);
    // only rows marked 'sent' whose log write did not finish are completed now.
    this.flushEmailAudits();
  }

  // AB#ST-041, TR-DAT-03 (criterion 1): the records one grant joins to, each read by the key the requirement names. All values
  // are bound parameters. Undefined when the grant does not exist. grantRelationships.ts assembles these rows.
  //   Grant -> PMS summary: GRANT_PK (grant_id); PMS summary -> PMS line items: GRANT_DOCNUMBER (document_number);
  //   Grant -> SF-425 reports, applications, assignments and alerts: GRANT_PK; Grant -> recipient registrations: UEI;
  //   Assignment -> contact: CONTACT_PK (contact id, matched on the assignment email); Grant -> program/office/portfolio: name
  //   fields, and the Payment Review Inbox by grant program; Payment request -> grant: GRANT_PK, GRANT_DOCNUMBER; payment
  //   request -> emails and history: the Request ID (request_number).
  readGrantRelationshipRows(grantId: number): GrantRelationshipRows | undefined {
    const grant = this.db
      .prepare(
        'SELECT id, fain, recipient, uei, grant_program AS grantProgram, program_office AS programOffice, portfolio FROM grant_record WHERE id = ?'
      )
      .get(grantId) as unknown as GrantRelationshipRows['grant'] | undefined;
    if (!grant) return undefined;
    const rows = <T>(sql: string, ...params: (string | number)[]): T[] =>
      this.db.prepare(sql).all(...params) as unknown as T[];
    const inbox = this.hasTable('payment_review_inbox')
      ? rows<{ email: string }>(
          'SELECT email FROM payment_review_inbox WHERE grant_program = ? AND active = 1 ORDER BY email',
          grant.grantProgram
        )
      : [];
    const requests = this.paymentRequestRowsForGrant(grantId);
    const refs = requests.map((r) => r.requestNumber);
    return {
      grant: { ...grant, id: Number(grant.id) },
      pmsSummary: rows(
        'SELECT document_number AS documentNumber, budget_start AS budgetStart, budget_end AS budgetEnd FROM grant_document_budget WHERE grant_id = ? ORDER BY id',
        grantId
      ),
      pmsLines: rows(
        `SELECT l.document_number AS documentNumber, l.document_status AS documentStatus, l.pms_status AS pmsStatus, l.fy, l.can,
                l.authorized, l.charged, l.disbursed
           FROM grant_pms_fco_line l
          WHERE l.document_number IN (SELECT d.document_number FROM grant_document_budget d WHERE d.grant_id = ?)
          ORDER BY l.id`,
        grantId
      ),
      sf425Reports: rows(
        'SELECT id, document_number AS documentNumber, reporting_period AS reportingPeriod, due_date AS dueDate, submitted, status FROM grant_ffr_report WHERE grant_id = ? ORDER BY id',
        grantId
      ),
      applications: rows(
        `SELECT 'PAA' AS type, application_number AS applicationNumber FROM grant_paa WHERE grant_id = ?
         UNION ALL
         SELECT 'NCC' AS type, application_number AS applicationNumber FROM grant_ncc WHERE grant_id = ?`,
        grantId,
        grantId
      ),
      // Recipient registrations: the grants that share this grant's UEI (UPV2_GRANT_UEI.UEI).
      recipientRegistrations: rows(
        `SELECT g2.id AS grantId, g2.fain, g2.uei_expiration_date AS ueiExpirationDate, g2.uei_registration_status AS ueiRegistrationStatus
           FROM grant_record g1
           JOIN grant_record g2 ON g2.uei = g1.uei
          WHERE g1.id = ? AND g1.uei <> ''
          ORDER BY g2.id`,
        grantId
      ),
      assignments: rows(
        `SELECT a.id, a.role, a.name, a.email, a.start_date AS startDate, a.end_date AS endDate,
                (SELECT MIN(c.id) FROM contact c WHERE a.email <> '' AND c.email = a.email) AS contactId
           FROM grant_assignment a
          WHERE a.grant_id = ?
          ORDER BY a.id`,
        grantId
      ),
      // AB#FIX-02, criterion 1: the grant's active alerts, read from GMPA_ALERT (see activeAlertRows).
      alerts: this.activeAlertRows([grantId]).map((a) => ({ alertType: a.alert, documentNumber: a.documentNumber })),
      // AB#ST-041 / FR-MPA-04: payment requests come from PAM_WF_PAYMENT_REQUEST (not the legacy payment_request table).
      paymentRequests: requests.map((r) => ({
        id: r.id,
        requestNumber: r.requestNumber,
        alert: paymentRequestAlertTags({ status: r.status, decision: r.decision, dueAt: r.dueAt }, new Date()).join(', '),
        decision: r.decision,
      })),
      paymentRequestEmails: refs.length === 0
        ? []
        : rows<GrantRelationshipRows['paymentRequestEmails'][number]>(
            `SELECT e.id, e.payment_request_ref AS paymentRequestRef, e.subject, e.sent_at AS sentAt
               FROM pam_email_sent e
              WHERE e.payment_request_ref IN (${refs.map(() => '?').join(', ')})
              ORDER BY e.id`,
            ...refs
          ),
      paymentRequestHistory: refs.length === 0
        ? []
        : rows<GrantRelationshipRows['paymentRequestHistory'][number]>(
            `SELECT h.record_id AS recordId, h.event_type AS eventType, h.created_at AS createdAt
               FROM event_log h
              WHERE h.record_type = 'paymentRequest'
                AND h.record_id IN (${refs.map(() => '?').join(', ')})
              ORDER BY h.id`,
            ...refs
          ),
      paymentReviewInboxEmails: inbox.map((r) => String(r.email)),
    };
  }

  // AB#ST-029, criterion 1 / AB#ST-041 (TR-DAT-03): the payment requests of one grant, read from PAM_WF_PAYMENT_REQUEST. A request
  // belongs to the grant when its routed document number is one of the grant's document numbers (grantsForDocument).
  private paymentRequestRowsForGrant(grantId: number): PaymentWorkflowRow[] {
    return this.paymentRequestWorkflowRows().filter((r) => this.grantsForDocument(r.documentNumber).some((g) => g.grantId === grantId));
  }

  // AB#ST-015, criterion 1 (NFR-PRF-02): indexes for the volumes in the requirement. Only indexes are added; no rows change.
  private installVolumeIndexes(): void {
    const indexes = [
      'CREATE INDEX IF NOT EXISTS idx_grant_record_fain ON grant_record (fain)',
      // AB#ST-015, criterion 1 (NFR-PRF-02): the Recipients filter and recipient grouping read grants by recipient.
      'CREATE INDEX IF NOT EXISTS idx_grant_record_recipient ON grant_record (recipient)',
      'CREATE INDEX IF NOT EXISTS idx_grant_assignment_grant ON grant_assignment (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_grant_assignment_email ON grant_assignment (email)',
      'CREATE INDEX IF NOT EXISTS idx_contact_email ON contact (email)',
      'CREATE INDEX IF NOT EXISTS idx_grant_history_grant ON grant_history (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_grant_note_grant ON grant_note (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_grant_alert_grant ON grant_alert (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_grant_document_budget_grant ON grant_document_budget (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_grant_ffr_report_grant ON grant_ffr_report (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_grant_paa_grant ON grant_paa (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_grant_ncc_grant ON grant_ncc (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_grant_pms_fco_line_grant ON grant_pms_fco_line (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_payment_request_grant ON payment_request (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_event_log_record ON event_log (record_type, record_id)',
      'CREATE INDEX IF NOT EXISTS idx_pam_email_sent_grant ON pam_email_sent (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_contact_history_email ON contact_history (email)',
    ];
    for (const sql of indexes) this.db.exec(sql);
  }

  // AB#P-01, criterion 2: the columns the grids filter, sort and join on (grant status, assignee, assignment role, alert type,
  // due dates, document number). Only indexes are added; no rows change. Kept apart from installVolumeIndexes (ST-015).
  private installWorkflowIndexes(): void {
    const indexes = [
      'CREATE INDEX IF NOT EXISTS idx_grant_record_status ON grant_record (status)',
      'CREATE INDEX IF NOT EXISTS idx_grant_assignment_name ON grant_assignment (name)',
      'CREATE INDEX IF NOT EXISTS idx_grant_assignment_role ON grant_assignment (role)',
      'CREATE INDEX IF NOT EXISTS idx_grant_alert_type ON grant_alert (alert_type)',
      'CREATE INDEX IF NOT EXISTS idx_grant_alert_document ON grant_alert (document_number)',
      'CREATE INDEX IF NOT EXISTS idx_grant_ffr_report_document ON grant_ffr_report (document_number)',
      'CREATE INDEX IF NOT EXISTS idx_grant_ffr_report_due ON grant_ffr_report (due_date)',
      'CREATE INDEX IF NOT EXISTS idx_grant_document_budget_document ON grant_document_budget (document_number)',
      'CREATE INDEX IF NOT EXISTS idx_grant_pms_fco_line_document ON grant_pms_fco_line (document_number)',
      'CREATE INDEX IF NOT EXISTS idx_payment_request_due ON payment_request (due_date)',
    ];
    for (const sql of indexes) this.db.exec(sql);
    // Indexes on tables the alert refresh and the MPA intake create. Each is created only when the table and column exist
    // (created on the next start when the table is created after this store).
    const deployedIndexes: [string, string, string][] = [
      ['GMPA_ALERT', 'GRANT_FAIN', 'idx_gmpa_alert_grant_fain'],
      ['GMPA_ALERT', 'SUBJECT_KEY', 'idx_gmpa_alert_subject_key'],
      ['GMPA_ALERT', 'ALERT_TYPE_CODE', 'idx_gmpa_alert_type_code'],
      ['PAM_WF_PAYMENT_REQUEST', 'REQUEST_REF', 'idx_pam_wf_payment_request_ref'],
      ['PAM_WF_PAYMENT_REQUEST', 'ROUTED_DOCUMENT_NUMBER', 'idx_pam_wf_payment_request_document'],
      ['PAM_WF_PAYMENT_REQUEST', 'DUE_AT', 'idx_pam_wf_payment_request_due'],
    ];
    for (const [table, column, name] of deployedIndexes) {
      if (this.hasTable(table) && this.hasColumn(table, column)) {
        this.db.exec(`CREATE INDEX IF NOT EXISTS ${name} ON ${table} (${column})`);
      }
    }
  }

  // AB#ST-012, criterion 1 (NFR-AUD-04): the database refuses any UPDATE or DELETE of the history and email log tables, so a
  // refused attempt leaves the entry unchanged. No user update of event_log is allowed, email_id included; the Sent Email
  // link is set only by the one-time backfill in the constructor, which lifts this trigger while it runs.
  private installLogImmutability(): void {
    for (const table of ['grant_history', 'contact_history', 'pam_email_sent', 'pam_email_sent_attachment']) {
      this.db.exec(
        `CREATE TRIGGER IF NOT EXISTS ${table}_no_update BEFORE UPDATE ON ${table} BEGIN SELECT RAISE(ABORT, 'History and email logs cannot be changed.'); END`
      );
      this.db.exec(
        `CREATE TRIGGER IF NOT EXISTS ${table}_no_delete BEFORE DELETE ON ${table} BEGIN SELECT RAISE(ABORT, 'History and email logs cannot be deleted.'); END`
      );
    }
    this.db.exec(
      "CREATE TRIGGER IF NOT EXISTS event_log_no_update BEFORE UPDATE ON event_log BEGIN SELECT RAISE(ABORT, 'History and email logs cannot be changed.'); END"
    );
    this.db.exec(
      "CREATE TRIGGER IF NOT EXISTS event_log_no_delete BEFORE DELETE ON event_log BEGIN SELECT RAISE(ABORT, 'History and email logs cannot be deleted.'); END"
    );
    this.installIntakeLogImmutability();
  }

  // AB#ST-012, criterion 1 (NFR-AUD-04): the received-email and workflow event-history tables are written by the MPA intake,
  // so they may not exist yet. Their triggers are installed for each table that exists; this runs at construction and
  // before the store reads those tables, so a table created later is protected once the store next uses it.
  private installIntakeLogImmutability(): void {
    for (const table of ['PAM_EMAIL_RECEIVED', 'PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY']) {
      if (!this.hasTable(table)) continue;
      this.db.exec(
        `CREATE TRIGGER IF NOT EXISTS ${table}_no_update BEFORE UPDATE ON ${table} BEGIN SELECT RAISE(ABORT, 'History and email logs cannot be changed.'); END`
      );
      this.db.exec(
        `CREATE TRIGGER IF NOT EXISTS ${table}_no_delete BEFORE DELETE ON ${table} BEGIN SELECT RAISE(ABORT, 'History and email logs cannot be deleted.'); END`
      );
    }
  }

  // AB#ST-015, criterion 1 (FR-ADM-03): every email template with its on/off state, for the Email templates screen.
  listAllEmailTemplates(): AdminEmailTemplate[] {
    const rows = this.db
      .prepare('SELECT id, name, alert_type AS alertType, subject, body, active FROM gmpa_email_template ORDER BY name, id')
      .all() as unknown as { id: number; name: string; alertType: string; subject: string; body: string; active: number }[];
    return rows.map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      alertType: String(r.alertType),
      subject: String(r.subject),
      body: String(r.body ?? ''),
      active: Number(r.active) === 1,
    }));
  }

  // AB#ST-015, criterion 2 (FR-ADM-03): turns one template on or off. Returns false when no template has that id.
  setEmailTemplateActive(id: number, active: boolean): boolean {
    const result = this.db
      .prepare('UPDATE gmpa_email_template SET active = ? WHERE id = ?')
      .run(active ? 1 : 0, id);
    return Number(result.changes) > 0;
  }

  // AB#ST-019, FR-GDP-08: stores one Post-Award Amendment of a grant (grant_paa). Values are bound parameters.
  addPostAwardAmendment(
    grantId: number,
    p: { applicationNumber: string; paaType: string; dateReceived: string; status: string; substatus: string }
  ): number {
    const result = this.db
      .prepare('INSERT INTO grant_paa (grant_id, application_number, paa_type, date_received, status, substatus) VALUES (?, ?, ?, ?, ?, ?)')
      .run(grantId, p.applicationNumber.trim(), p.paaType.trim(), p.dateReceived.trim(), p.status.trim(), p.substatus.trim());
    return Number(result.lastInsertRowid);
  }

  // AB#ST-019, FR-GDP-08, criterion 1: the Post-Award Amendments of a grant, with the active alerts of each application number.
  // Order and the open/completed choice are applied by the caller (postAwardAmendments.ts).
  listPostAwardAmendments(grantId: number): PostAwardAmendmentRecord[] {
    const rows = this.db
      .prepare('SELECT id, application_number AS applicationNumber, paa_type AS paaType, date_received AS dateReceived, status, substatus FROM grant_paa WHERE grant_id = ? ORDER BY id')
      .all(grantId) as unknown as Omit<PostAwardAmendmentRecord, 'alerts'>[];
    return rows.map((r) => {
      const applicationNumber = String(r.applicationNumber);
      // A PAA without an application number has no alerts of its own.
      const alerts = applicationNumber.trim() === '' ? [] : this.applicationAlerts(grantId, applicationNumber);
      return {
        id: Number(r.id),
        applicationNumber,
        paaType: String(r.paaType),
        dateReceived: String(r.dateReceived),
        status: String(r.status),
        substatus: String(r.substatus),
        alerts,
      };
    });
  }

  // AB#ST-020, FR-GDP-09: stores one Non-Competing Continuation of a grant (grant_ncc). Values are bound parameters.
  addNonCompetingContinuation(
    grantId: number,
    p: { applicationNumber: string; dateReceived: string; status: string; substatus: string }
  ): number {
    const result = this.db
      .prepare('INSERT INTO grant_ncc (grant_id, application_number, date_received, status, substatus) VALUES (?, ?, ?, ?, ?)')
      .run(grantId, p.applicationNumber.trim(), p.dateReceived.trim(), p.status.trim(), p.substatus.trim());
    return Number(result.lastInsertRowid);
  }

  // AB#ST-020, criterion 1 (FR-GDP-09): the Non-Competing Continuations of a grant, with the active alerts of each application
  // number. Order and the open/completed choice are applied by the caller (ncc.ts).
  listNonCompetingContinuations(grantId: number): NonCompetingContinuationRecord[] {
    const rows = this.db
      .prepare('SELECT id, application_number AS applicationNumber, date_received AS dateReceived, status, substatus FROM grant_ncc WHERE grant_id = ? ORDER BY id')
      .all(grantId) as unknown as Omit<NonCompetingContinuationRecord, 'alerts'>[];
    return rows.map((r) => {
      const applicationNumber = String(r.applicationNumber);
      // An NCC without an application number has no alerts of its own.
      const alerts = applicationNumber.trim() === '' ? [] : this.applicationAlerts(grantId, applicationNumber);
      return {
        id: Number(r.id),
        applicationNumber,
        dateReceived: String(r.dateReceived),
        status: String(r.status),
        substatus: String(r.substatus),
        alerts,
      };
    });
  }

  // AB#ST-017, FR-GDP-06 (criteria 1, 3): the PMS document number lines of a grant, in stored order. Each line lists the grants
  // its document number links to, in grant number order, with each grant's PMS status (BR-GEN-12, BR-MPA-31); alerts are the
  // active alerts recorded on the document number. The filters (Active / All) are applied by financialSummary.ts.
  listFinancialLines(grantId: number): PmsFinancialLine[] {
    const rows = this.db
      .prepare(
        'SELECT document_number AS documentNumber, document_status AS documentStatus, fy, can, obligation_start AS obligationStart, obligation_end AS obligationEnd, authorized, charged, disbursed, expired FROM grant_pms_fco_line WHERE grant_id = ? ORDER BY id'
      )
      .all(grantId) as unknown as Omit<PmsFinancialLine, 'alerts' | 'grants'>[];
    const grantRows = this.db
      .prepare('SELECT g.fain AS grantNumber, l.pms_status AS pmsStatus FROM grant_pms_fco_line l JOIN grant_record g ON g.id = l.grant_id WHERE l.document_number = ? ORDER BY g.fain, l.id');
    // AB#FIX-02, criterion 1: the document alerts of the grant, read from GMPA_ALERT (see activeAlertRows).
    const documentAlerts = this.activeAlertRows([grantId]).filter((a) => a.documentNumber !== '');
    return rows.map((r) => {
      const documentNumber = String(r.documentNumber);
      const linked = documentNumber.trim() === '';
      const alerts = linked
        ? []
        : [...new Set(documentAlerts.filter((a) => a.documentNumber === documentNumber).map((a) => a.alert))];
      const grants = linked
        ? []
        : (grantRows.all(documentNumber) as unknown as { grantNumber: string; pmsStatus: string }[]).map((g) => ({
            grantNumber: String(g.grantNumber),
            pmsStatus: String(g.pmsStatus),
          }));
      return {
        documentNumber,
        documentStatus: String(r.documentStatus),
        alerts,
        fy: String(r.fy),
        can: String(r.can),
        obligationStart: String(r.obligationStart),
        obligationEnd: String(r.obligationEnd),
        authorized: Number(r.authorized),
        charged: Number(r.charged),
        disbursed: Number(r.disbursed),
        expired: r.expired === null ? null : Number(r.expired),
        grants,
      };
    });
  }

  // AB#ST-020, FR-FLT-02, criterion 1: the saved filters of one user (PAM_USER_SAVED_FILTER), oldest first. Only the
  // user's own filters are read; the query is parameterized.
  // AB#ST-019, criterion 2: the filters of one grid only (GRID_ID).
  listSavedFilters(userEmail: string, gridId: string = GRANTS_SAVED_FILTER_GRID): { id: number; name: string; filters: GrantFilters; isDefault: boolean }[] {
    const rows = this.db
      .prepare('SELECT ID AS id, NAME AS name, FILTERS AS filters, IS_DEFAULT AS isDefault FROM PAM_USER_SAVED_FILTER WHERE USER_EMAIL = ? AND GRID_ID = ? ORDER BY ID')
      .all(userEmail, gridId) as unknown as { id: number; name: string; filters: string; isDefault: number }[];
    return rows
      .filter((r) => String(r.name).trim() !== '')
      .map((r) => ({
        id: Number(r.id),
        name: String(r.name).trim(),
        filters: parseSavedFilterValues(String(r.filters)),
        isDefault: Number(r.isDefault) === 1,
      }));
  }

  // AB#ST-021, criterion 1 (FR-FLT-03): the user's default saved filter (the first one marked default), or undefined when none.
  defaultSavedFilter(userEmail: string): { id: number; name: string; filters: GrantFilters; isDefault: boolean } | undefined {
    return this.listSavedFilters(userEmail).find((f) => f.isDefault);
  }

  // AB#ST-022, FR-FLT-04, criteria 2-3: the star of a saved filter. A filter that is not the default becomes the only
  // default of the user's filters; the default filter is unset. Only the user's own filter is changed (parameterized).
  // Returns false when the user has no saved filter with this id.
  toggleSavedFilterDefault(userEmail: string, id: number): boolean {
    const row = this.db
      .prepare('SELECT IS_DEFAULT AS isDefault FROM PAM_USER_SAVED_FILTER WHERE ID = ? AND USER_EMAIL = ?')
      .get(id, userEmail) as unknown as { isDefault: number } | undefined;
    if (row === undefined) return false;
    this.db.exec('BEGIN');
    try {
      this.db.prepare('UPDATE PAM_USER_SAVED_FILTER SET IS_DEFAULT = 0 WHERE USER_EMAIL = ?').run(userEmail);
      if (Number(row.isDefault) !== 1) {
        this.db.prepare('UPDATE PAM_USER_SAVED_FILTER SET IS_DEFAULT = 1 WHERE ID = ? AND USER_EMAIL = ?').run(id, userEmail);
      }
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return true;
  }

  // AB#ST-022, FR-FLT-04, criteria 5: removes one of the user's saved filters. Returns false when none matches.
  // AB#ST-027, criterion 2 (PERM-12): the id alone is not enough; a filter saved by another user is never matched (so 404).
  deleteSavedFilter(userEmail: string, id: number): boolean {
    const result = this.db
      .prepare('DELETE FROM PAM_USER_SAVED_FILTER WHERE ID = ? AND USER_EMAIL = ?')
      .run(id, userEmail);
    return Number(result.changes) > 0;
  }

  // AB#ST-019, criterion 2 (VAL-22): true when the user already has a saved filter with this name on this grid (the name is
  // compared as trimmed, case-sensitively). Parameterized.
  savedFilterNameTaken(userEmail: string, name: string, gridId: string = GRANTS_SAVED_FILTER_GRID): boolean {
    const row = this.db
      .prepare('SELECT ID AS id FROM PAM_USER_SAVED_FILTER WHERE USER_EMAIL = ? AND GRID_ID = ? AND NAME = ?')
      .get(userEmail, gridId, name.trim());
    return row !== undefined;
  }

  // AB#ST-023, FR-FLT-05 (criteria 1-2): "Save filter" on Grant Detail stores the current filters under a name, as the
  // signed-in user's own filter (PAM_USER_SAVED_FILTER). Only the Grants filter fields with values are kept, as JSON; the
  // name and the JSON are bound parameters. The new filter is not the default unless makeDefault is set (AB#ST-031,
  // criterion 3): then it becomes the only default of the user's filters, in the same transaction as the insert.
  // Returns the new filter's id.
  // AB#ST-019, criteria 1-2: the grid (gridId), the keyword text and the selected tab are stored with the filter.
  addSavedFilter(
    userEmail: string,
    name: string,
    filters: GrantFilters,
    makeDefault = false,
    view: { gridId?: string; keyword?: string; tab?: string } = {}
  ): number {
    const values: Partial<Record<keyof GrantFilters, string[]>> = {};
    for (const f of SAVED_FILTER_FIELDS) {
      const v = filterValues(filters[f]);
      if (v.length > 0) values[f] = v;
    }
    const gridId = view.gridId ?? GRANTS_SAVED_FILTER_GRID;
    const insert = () => this.db
      .prepare('INSERT INTO PAM_USER_SAVED_FILTER (USER_EMAIL, NAME, FILTERS, GRID_ID, KEYWORD, TAB, IS_DEFAULT, CREATED_AT) VALUES (?, ?, ?, ?, ?, ?, 0, ?)')
      .run(
        userEmail,
        name.trim(),
        JSON.stringify(values),
        gridId,
        (view.keyword ?? '').trim().slice(0, 100),
        (view.tab ?? '').trim().slice(0, 100),
        new Date().toISOString()
      );
    if (!makeDefault) return Number(insert().lastInsertRowid);
    this.db.exec('BEGIN');
    try {
      const id = Number(insert().lastInsertRowid);
      this.db.prepare('UPDATE PAM_USER_SAVED_FILTER SET IS_DEFAULT = 0 WHERE USER_EMAIL = ? AND GRID_ID = ?').run(userEmail, gridId);
      this.db.prepare('UPDATE PAM_USER_SAVED_FILTER SET IS_DEFAULT = 1 WHERE ID = ? AND USER_EMAIL = ?').run(id, userEmail);
      this.db.exec('COMMIT');
      return id;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  // ST-017 AC1: stores one event for a grant, recipient or payment request.
  // user is the acting user; when empty the event is an automation event and is stored as "System".
  recordEvent(e: {
    recordType: EventRecordType;
    recordId: string;
    eventTypeId: number;
    eventType: string;
    user?: string;
    field?: string;
    oldValue?: string;
    newValue?: string;
    comment?: string;
    // AB#ST-016, criterion 3: the sent email of a Sent Email event (0 or omitted when none).
    emailId?: number;
  }): void {
    if (!(EVENT_RECORD_TYPES as readonly string[]).includes(e.recordType)) throw new Error('Invalid record type.');
    if (!Number.isInteger(e.eventTypeId) || e.eventType.trim() === '') throw new Error('Invalid event type.');
    this.db
      .prepare(
        'INSERT INTO event_log (record_type, record_id, event_type_id, event_type, user_name, field, old_value, new_value, comment, created_at, email_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(e.recordType, e.recordId, e.eventTypeId, e.eventType.trim(), e.user?.trim() || 'System', (e.field ?? '').trim(),
        e.oldValue ?? '', e.newValue ?? '', e.comment ?? '', new Date().toISOString(), e.emailId ?? 0);
  }

  // AB#ST-016, criterion 3 (FR-HIS-01): the latest history events of a grant, newest first, with the excluded grant event
  // types left out. Each entry carries the id of its sent email (0 when none), for the "View Email" link.
  listGrantActivity(grantId: number, limit: number): GrantActivityEntry[] {
    // AB#ST-016, criterion 3: grant events are keyed "g-<id>" or by the bare number (both are read); newest timestamp first,
    // the row id breaks ties so the order is deterministic.
    const rows = this.db
      .prepare(
        `SELECT event_type_id AS eventTypeId, event_type AS eventType, user_name AS user, field, old_value AS oldValue,
                new_value AS newValue, comment, created_at AS createdAt, email_id AS emailId
         FROM event_log WHERE record_type = 'grant' AND record_id IN (?, ?) ORDER BY created_at DESC, id DESC`
      )
      .all(grantRecordId(grantId), String(grantId)) as unknown as GrantActivityEntry[];
    return rows
      .filter((r) => !EXCLUDED_GRANT_EVENTS.includes(Number(r.eventTypeId)))
      .slice(0, Math.max(0, limit))
      .map((r) => ({ ...r, emailId: Number(r.emailId ?? 0) }));
  }

  // AB#PAM-10, criterion 1 (FR-GDP-02): the PAM notes of a grant (grant_note), newest first. One page is read in SQL (LIMIT and
  // OFFSET), so a grant with many notes never loads them all. Values are bound parameters. Use countGrantNotes for the total.
  // AB#PAM-10, round 3 (correctness): notes beyond the first page are reachable through the offset, not dropped.
  listGrantNotes(grantId: number, limit: number, offset = 0): GrantNoteRecord[] {
    const rows = this.db
      .prepare(
        'SELECT id, tag, note AS text, created_by AS createdBy, created_at AS createdAt FROM grant_note WHERE grant_id = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?'
      )
      .all(grantId, Math.max(0, Math.trunc(limit)), Math.max(0, Math.trunc(offset))) as unknown as GrantNoteRecord[];
    return rows.map((r) => ({
      id: Number(r.id),
      tag: String(r.tag ?? ''),
      text: String(r.text ?? ''),
      createdBy: String(r.createdBy ?? ''),
      createdAt: String(r.createdAt ?? ''),
    }));
  }

  // AB#PAM-10, round 3 (correctness): the number of PAM notes of a grant, so the notes pager can show the total.
  countGrantNotes(grantId: number): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS n FROM grant_note WHERE grant_id = ?')
      .get(grantId) as unknown as { n: number } | undefined;
    return Number(row?.n ?? 0);
  }

  // AB#PAM-10, criterion 5 (FR-GDP-04, BR-MPA-70) / round 3 (performance): the payment request alert cards of one grant, read in SQL.
  // Only the requests routed to one of the grant's document numbers are read. The links are the ones grantsForDocument uses: the
  // grant's budgets, SF-425 reports, upstream documents and PMS lines, and the SF-425 / document alerts of its FAIN. A card is an
  // undecided request whose due time is Overdue, Due Soon or Pending (needs-routing alone gives no card). Values are bound parameters.
  listGrantPaymentRequestAlertCards(grantId: number, now: Date = new Date()): { id: number; requestNumber: string; tag: string }[] {
    if (!this.hasTable('PAM_WF_PAYMENT_REQUEST') || !this.hasTable('grant_record')) return [];
    const t = 'PAM_WF_PAYMENT_REQUEST';
    const docSources: string[] = [];
    const params: number[] = [];
    for (const table of ['grant_document_budget', 'grant_ffr_report', 'grant_upstream_document', 'grant_pms_fco_line']) {
      if (!this.hasTable(table)) continue;
      docSources.push(`SELECT document_number AS d FROM ${table} WHERE grant_id = ?`);
      params.push(grantId);
    }
    if (this.alertTablesExist()) {
      docSources.push(
        "SELECT a.SUBJECT_KEY AS d FROM GMPA_ALERT a JOIN grant_record g ON g.fain = a.GRANT_FAIN WHERE g.id = ? AND a.SUBJECT_KIND IN ('SF425', 'DOCUMENT')"
      );
      params.push(grantId);
    }
    if (docSources.length === 0) return [];
    const rows = this.db
      .prepare(
        `SELECT ID AS id, REQUEST_REF AS requestNumber, COALESCE(STATUS, '') AS status, ${this.blankIfMissing(t, 'DUE_AT')} AS dueAt
           FROM ${t}
          WHERE REQUEST_REF IS NOT NULL AND REQUEST_REF <> ''
            AND TRIM(${this.blankIfMissing(t, 'ROUTED_DOCUMENT_NUMBER')}) <> ''
            AND TRIM(${this.blankIfMissing(t, 'ROUTED_DOCUMENT_NUMBER')}) IN (SELECT d FROM (${docSources.join(' UNION ')}))
          ORDER BY RECEIVED_AT DESC, ID DESC`
      )
      .all(...params) as unknown as { id: number; requestNumber: string; status: string; dueAt: string }[];
    const cards: { id: number; requestNumber: string; tag: string }[] = [];
    for (const r of rows) {
      const tags = paymentRequestAlertTags({ status: String(r.status ?? ''), decision: '', dueAt: String(r.dueAt ?? '') }, now);
      const tag = tags.find((x) => x === PMT_REQ_TAGS.overdue || x === PMT_REQ_TAGS.dueSoon || x === PMT_REQ_TAGS.pending);
      if (tag !== undefined) cards.push({ id: Number(r.id), requestNumber: String(r.requestNumber), tag });
    }
    return cards;
  }

  // AB#ST-016, criterion 3: one sent email (PAM_EMAIL_SENT) for the "View Email" page; undefined when no email has the id.
  getSentEmail(id: number): SentEmailDetail | undefined {
    if (!Number.isInteger(id) || id <= 0) return undefined;
    return this.db
      .prepare(
        `SELECT id, sender_name AS senderName, sender_email AS senderEmail, to_addresses AS toAddresses,
                cc_addresses AS ccAddresses, subject, body, template_type AS templateType, sent_at AS sentAt
         FROM pam_email_sent WHERE id = ?`
      )
      .get(id) as unknown as SentEmailDetail | undefined;
  }

  // AB#ST-016, criterion 2 (FR-GDP-05): the recipient state, EIN and UEI details of a grant, as recorded (empty when not recorded).
  grantRecipientDetails(grantId: number): { recipientState: string; businessType: string; ein: string; uei: string; ueiRegistrationStatus: string; ueiExpirationDate: string } {
    const row = this.db
      .prepare(
        `SELECT recipient_state AS recipientState, business_type AS businessType, recipient_ein AS ein, uei, uei_registration_status AS ueiRegistrationStatus,
                uei_expiration_date AS ueiExpirationDate FROM grant_record WHERE id = ?`
      )
      .get(grantId) as unknown as { recipientState: string; businessType: string; ein: string; uei: string; ueiRegistrationStatus: string; ueiExpirationDate: string } | undefined;
    return {
      recipientState: String(row?.recipientState ?? ''),
      businessType: String(row?.businessType ?? ''),
      ein: String(row?.ein ?? ''),
      uei: String(row?.uei ?? ''),
      ueiRegistrationStatus: String(row?.ueiRegistrationStatus ?? ''),
      ueiExpirationDate: String(row?.ueiExpirationDate ?? ''),
    };
  }

  // AB#PAM-10, criterion 4 (FR-REC-04): the contacts of one recipient, read in SQL from the assignments of its grants (the grants
  // with that recipient name; with a UEI given, only those with that UEI). Recipient contacts hold a recipient-side role (AO, PI/PD);
  // grantor contacts hold any other role. Each contact lists its roles and the number of its grants that are not CLOSED.
  listRecipientContacts(recipient: string, uei?: string): { recipientContacts: RecipientContactSummary[]; grantorContacts: RecipientContactSummary[] } {
    const clauses = ['TRIM(g.recipient) = ?'];
    const params: string[] = [recipient.trim()];
    if (uei !== undefined) {
      clauses.push('TRIM(g.uei) = ?');
      params.push(uei.trim());
    }
    const rows = this.db
      .prepare(
        `SELECT a.name AS name, a.email AS email, a.role AS role, g.id AS grantId, g.status AS status
           FROM grant_assignment a JOIN grant_record g ON g.id = a.grant_id
          WHERE ${clauses.join(' AND ')}
          ORDER BY a.name, a.id`
      )
      .all(...params) as unknown as { name: string; email: string; role: string; grantId: number; status: string }[];
    const groups = new Map<string, { name: string; email: string; recipientSide: boolean; roles: Set<string>; grants: Set<number> }>();
    for (const r of expandRoles(rows)) {
      const role = grantRoleCode(r.role);
      if (role === '') continue;
      const recipientSide = RECIPIENT_ROLES.includes(role);
      const key = `${recipientSide ? 'R' : 'G'}\u0000${r.name}\u0000${r.email}`;
      let group = groups.get(key);
      if (group === undefined) {
        group = { name: r.name, email: r.email, recipientSide, roles: new Set<string>(), grants: new Set<number>() };
        groups.set(key, group);
      }
      group.roles.add(role);
      if (grantStatusValue(r.status) !== 'Closed') group.grants.add(Number(r.grantId));
    }
    const summaries = [...groups.values()].map((g) => ({
      name: g.name,
      email: g.email,
      roles: [...g.roles].sort((a, b) => roleSortOrder(a) - roleSortOrder(b) || a.localeCompare(b)),
      activeGrants: g.grants.size,
      recipientSide: g.recipientSide,
    }));
    const byName = (a: RecipientContactSummary, b: RecipientContactSummary) => a.name.localeCompare(b.name) || a.email.localeCompare(b.email);
    return {
      recipientContacts: summaries.filter((s) => s.recipientSide).sort(byName).map(({ recipientSide: _side, ...s }) => s),
      grantorContacts: summaries.filter((s) => !s.recipientSide).sort(byName).map(({ recipientSide: _side, ...s }) => s),
    };
  }

  // AB#ST-061, criterion 1 (UPV2_GRANT.USASPENDING_URL): the grant's stored USASpending address, '' when none is recorded.
  // Read only when the grant record carries the column (the column is synced from UPV2_GRANT); otherwise nothing is shown.
  getGrantUsaspendingUrl(grantId: number): string {
    const columns = this.db.prepare('PRAGMA table_info(grant_record)').all() as unknown as { name: string }[];
    if (!columns.some((c) => String(c.name) === 'usaspending_url')) return '';
    const row = this.db.prepare('SELECT usaspending_url AS url FROM grant_record WHERE id = ?').get(grantId) as unknown as { url: string } | undefined;
    return String(row?.url ?? '').trim();
  }

  // AB#ST-016, criterion 2 (FR-GDP-05): records the recipient's EIN and UEI registration status of a grant (parameterized).
  // Stamps the grant record's Last Updated time, as the other grant record writes do.
  setGrantRecipientRegistration(grantId: number, ein: string, registrationStatus: string): boolean {
    return Number(this.db
      .prepare('UPDATE grant_record SET recipient_ein = ?, uei_registration_status = ?, updated_at = ? WHERE id = ?')
      .run(ein.trim(), registrationStatus.trim(), new Date().toISOString(), grantId).changes) > 0;
  }

  // AB#ST-016, criterion 3 (BR-EML / FR-HIS-01): where a sent email is linked to a grant history event (View Email), and the
  // payment request it belongs to ('' when none). Undefined when no sent email has the id.
  sentEmailAccess(id: number): { onGrantHistory: boolean; paymentRequestRef: string } | undefined {
    if (!Number.isInteger(id) || id <= 0) return undefined;
    const row = this.db
      .prepare(
        `SELECT p.payment_request_ref AS paymentRequestRef,
                EXISTS (SELECT 1 FROM event_log e WHERE e.record_type = 'grant' AND e.email_id = p.id) AS onGrantHistory
         FROM pam_email_sent p WHERE p.id = ?`
      )
      .get(id) as unknown as { paymentRequestRef: string; onGrantHistory: number } | undefined;
    if (row === undefined) return undefined;
    return { onGrantHistory: Number(row.onGrantHistory) === 1, paymentRequestRef: String(row.paymentRequestRef ?? '') };
  }

  // ST-017 AC2: events of a record for its History tab; excluded event type ids are left out.
  // Grants and recipients default to the pam.history.* settings; payment requests show everything.
  listEvents(
    recordType: EventRecordType,
    recordId: string,
    excludedTypeIds?: readonly number[]
  ): EventLogEntry[] {
    const excluded = excludedTypeIds ??
      (recordType === 'grant' ? EXCLUDED_GRANT_EVENTS : recordType === 'recipient' ? EXCLUDED_RECIPIENT_EVENTS : []);
    const rows = this.db
      .prepare(
        `SELECT record_type AS recordType, record_id AS recordId, event_type_id AS eventTypeId, event_type AS eventType,
                user_name AS user, field AS field, old_value AS oldValue, new_value AS newValue, comment, created_at AS createdAt
         FROM event_log WHERE record_type = ? AND record_id = ? ORDER BY id`
      )
      .all(recordType, recordId) as unknown as EventLogEntry[];
    return rows.filter((r) => !excluded.includes(r.eventTypeId));
  }

  // ST-016 AC1: writeback error log entry for one failed upstream attempt.
  // AB#ST-059, TR-INT-05 (AC2): the error is also written to UPV2_ADMIN_WRITEBACK_ERROR_LOG, the admin writeback error log named
  // by the requirement. The table is created here when it is missing. The existing writeback_error_log table is still written.
  logWritebackError(grantId: number, attempt: number, message: string): void {
    const createdAt = new Date().toISOString();
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS UPV2_ADMIN_WRITEBACK_ERROR_LOG (ID INTEGER PRIMARY KEY AUTOINCREMENT, GRANT_ID INTEGER NOT NULL, ATTEMPT INTEGER NOT NULL, MESSAGE TEXT NOT NULL, CREATED_AT TEXT NOT NULL)'
    );
    this.db
      .prepare('INSERT INTO UPV2_ADMIN_WRITEBACK_ERROR_LOG (GRANT_ID, ATTEMPT, MESSAGE, CREATED_AT) VALUES (?, ?, ?, ?)')
      .run(grantId, attempt, message, createdAt);
    this.db
      .prepare('INSERT INTO writeback_error_log (grant_id, attempt, message, created_at) VALUES (?, ?, ?, ?)')
      .run(grantId, attempt, message, createdAt);
  }

  listWritebackErrors(): { grantId: number; attempt: number; message: string }[] {
    return this.db
      .prepare('SELECT grant_id AS grantId, attempt, message FROM writeback_error_log ORDER BY id')
      .all() as unknown as { grantId: number; attempt: number; message: string }[];
  }

  // ST-009 AC2: logs a sent email and adds a "Sent Email" history event on each grant of the record.
  recordEmailSent(e: {
    grantIds: number[];
    recipient: string;
    senderName: string;
    senderEmail: string;
    to: string;
    cc: string;
    bcc: string;
    subject: string;
    body?: string;
    // AB#ST-010, criterion 1: the HTML part of the email, when it has one.
    html?: string;
    templateType: string;
    testMode: boolean;
    sentAt?: string;
  }): void {
    this.db.exec('BEGIN');
    try {
      this.writeEmailAudit(e);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  // ST-028 / BR-EML-03, criterion 1: durable outbox so a sent email is never left without its log and history.
  // The payload is stored before sending; it is completed (logged, history event, outbox row removed) after sending.
  beginEmailAudit(e: Parameters<ContactStore['recordEmailSent']>[0]): number {
    const r = this.db
      .prepare("INSERT INTO pam_email_outbox (payload, state, created_at) VALUES (?, 'pending', ?)")
      .run(JSON.stringify({ ...e, sentAt: e.sentAt ?? new Date().toISOString() }), new Date().toISOString());
    return Number(r.lastInsertRowid);
  }

  // The send failed: nothing was sent, so nothing is audited.
  abandonEmailAudit(id: number): void {
    this.db.prepare("DELETE FROM pam_email_outbox WHERE id = ? AND state = 'pending'").run(id);
  }

  // The send succeeded: from now on the entry must end up in the log, even if completing fails and is retried.
  markEmailSent(id: number): void {
    this.db
      .prepare("UPDATE pam_email_outbox SET state = 'sent', payload = json_set(payload, '$.sentAt', ?) WHERE id = ?")
      .run(new Date().toISOString(), id);
  }

  completeEmailAudit(id: number): void {
    this.db.exec('BEGIN');
    try {
      const row = this.db.prepare("SELECT payload FROM pam_email_outbox WHERE id = ? AND state = 'sent'").get(id) as
        | { payload: string }
        | undefined;
      if (row) {
        const payload = JSON.parse(row.payload);
        if (payload.kind === 'paymentRequest') {
          // AB#ST-010, criterion 1: a payment request email is completed with its attachments and history event.
          const attachments = ((payload.attachments ?? []) as { filename: string; contentType: string; contentBase64: string }[]).map(
            (a) => ({ filename: a.filename, contentType: a.contentType, content: Buffer.from(a.contentBase64, 'base64') })
          );
          this.insertPaymentRequestEmail(payload.ref, payload, payload.actor ?? '', payload.sentAt, attachments);
        } else {
          this.writeEmailAudit(payload);
        }
        this.db.prepare('DELETE FROM pam_email_outbox WHERE id = ?').run(id);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  // Retries every sent email whose log/history write did not complete; returns the number completed.
  flushEmailAudits(): number {
    const rows = this.db.prepare("SELECT id FROM pam_email_outbox WHERE state = 'sent' ORDER BY id").all() as unknown as { id: number }[];
    let done = 0;
    for (const r of rows) {
      try {
        this.completeEmailAudit(r.id);
        done += 1;
      } catch {
        // stays in the outbox for the next retry
      }
    }
    return done;
  }

  private writeEmailAudit(e: {
    grantIds: number[];
    recipient: string;
    senderName: string;
    senderEmail: string;
    to: string;
    cc: string;
    bcc: string;
    subject: string;
    body?: string;
    // AB#ST-010, criterion 1: the HTML part of the email, when it has one.
    html?: string;
    templateType: string;
    testMode: boolean;
    sentAt?: string;
    // ST-012 AC4 / ST-017 AC1: Request ID of a payment request email (empty for other emails).
    paymentRequestRef?: string;
    // AB#ST-009, criterion 1: the acting user of the email (decision user, or empty for "System").
    actor?: string;
  }): void {
    const now = e.sentAt ?? new Date().toISOString();
    {
      // ST-028 / BR-EML-03, criterion 1: sender, to, cc, bcc, subject, body, time, grant/recipient, template type.
      const sent = this.db
        .prepare(
          `INSERT INTO pam_email_sent (grant_id, recipient, sender_name, sender_email, to_addresses, cc_addresses, bcc_addresses, subject, body, body_html, template_type, test_mode, sent_at, payment_request_ref)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(e.grantIds.length === 1 ? e.grantIds[0] : null, e.recipient, e.senderName, e.senderEmail, e.to, e.cc, e.bcc,
          e.subject, e.body ?? '', e.html ?? '', e.templateType, e.testMode ? 1 : 0, now, e.paymentRequestRef ?? '');
      // AB#ST-016, criterion 3: the sent email's id is kept on its grant Sent Email events (the "View Email" link).
      const emailId = Number(sent.lastInsertRowid);
      // ST-017 AC1: Sent Email is stored in the event log for each grant (and its recipient).
      const who = e.senderEmail || e.senderName;
      for (const id of e.grantIds) {
        this.recordEvent({ recordType: 'grant', recordId: grantRecordId(id), eventTypeId: EVENT_TYPE_SENT_EMAIL,
          eventType: 'Sent Email', user: who, newValue: e.subject, comment: e.templateType, emailId });
      }
      if (e.recipient.trim() !== '') {
        this.recordEvent({ recordType: 'recipient', recordId: e.recipient, eventTypeId: EVENT_TYPE_SENT_EMAIL,
          eventType: 'Sent Email', user: who, newValue: e.subject, comment: e.templateType });
      }
      // AB#ST-009, criterion 1 (AC1): a payment request email (decision to PMS) is also a history event on its request.
      if ((e.paymentRequestRef ?? '') !== '') {
        this.recordPaymentRequestSentEvent(e.paymentRequestRef as string, emailId, e.actor, e.subject, e.templateType);
      }
    }
  }

  // Home dashboard, AB#ST-001, FR-HOME-01: the grants the user holds an active GMS, GMO, PO or PAO assignment on (matched
  // by email). Active: started (no start date, or not after today) and not ended (no end date, or not before today), the
  // same rule as the By Contact active scope.
  listAssignedGrants(userEmail: string): AssignedGrantRow[] {
    const email = userEmail.trim().toLowerCase();
    if (email === '') return [];
    const today = new Date().toISOString().slice(0, 10);
    const homeRoles = ['GMS', 'GMO', 'PO', 'PAO', 'GMS Assignment', 'GMO Assignment', 'PO Assignment', 'PAO Assignment'];
    const activeGrantIds = new Set(
      (this.db
        .prepare('SELECT grant_id AS grantId, role, start_date AS startDate, end_date AS endDate FROM grant_assignment WHERE LOWER(TRIM(email)) = ?')
        .all(email) as unknown as { grantId: number; role: string; startDate: string; endDate: string }[])
        .filter((a) =>
          parseRoles(a.role).some((r) => homeRoles.includes(r)) &&
          (a.startDate.slice(0, 10) === '' || a.startDate.slice(0, 10) <= today) &&
          (a.endDate.slice(0, 10) === '' || a.endDate.slice(0, 10) >= today)
        )
        .map((a) => a.grantId)
    );
    if (activeGrantIds.size === 0) return [];
    const rows = (this.db
      .prepare(
        `SELECT g.id AS id, g.fain AS fain, g.recipient AS recipient, g.portfolio AS portfolio, g.region AS region,
                g.grant_program AS grantProgram, g.program_office AS programOffice,
                g.budget_period_end AS budgetPeriodEnd, g.project_period_end AS projectPeriodEnd
         FROM grant_record g
         WHERE EXISTS (SELECT 1 FROM grant_assignment a WHERE a.grant_id = g.id AND LOWER(TRIM(a.email)) = ?)
         ORDER BY g.fain, g.id`
      )
      .all(email) as unknown as Omit<AssignedGrantRow, 'gmo' | 'alerts' | 'noteTags'>[]).filter((r) => activeGrantIds.has(r.id));
    const gmoStmt = this.db.prepare("SELECT DISTINCT name FROM grant_assignment WHERE grant_id = ? AND (',' || REPLACE(role, ' ', '') || ',') LIKE '%,GMO,%' ORDER BY name");
    const tagStmt = this.db.prepare("SELECT DISTINCT tag AS t FROM grant_note WHERE grant_id = ? AND tag <> '' ORDER BY tag");
    // AB#FIX-02, criterion 1: the active alerts of the grants listed, read from GMPA_ALERT (see activeAlertRows).
    const alertsByGrant = new Map<number, { alert: string; since: string }[]>();
    for (const a of this.activeAlertRows(rows.map((r) => r.id))) {
      alertsByGrant.set(a.grantId, [...(alertsByGrant.get(a.grantId) ?? []), a]);
    }
    return rows.map((r) => {
      const alertRows = alertsByGrant.get(r.id) ?? [];
      // AB#ST-004, BR-MET-05: the earliest known start day of each alert (alerts without one are left out).
      const alertSince: Record<string, string> = {};
      for (const a of alertRows) {
        if (a.since !== '' && (alertSince[a.alert] === undefined || a.since < alertSince[a.alert])) alertSince[a.alert] = a.since;
      }
      return {
        ...r,
        gmo: (gmoStmt.all(r.id) as unknown as { name: string }[]).map((x) => x.name).join(', '),
        alerts: [...new Set(alertRows.map((x) => x.alert))],
        alertSince,
        noteTags: (tagStmt.all(r.id) as unknown as { t: string }[]).map((x) => x.t),
      };
    });
  }

  // AB#ST-003, criteria 1-2 (FR-HOME-03, BR-MET-04): Grant Progress tiles for the given grants, from the grant event log in
  // the last 30 days up to now. Assumptions: a PAA or NCC event whose status becomes COMPLETE, an SF-425 event whose status
  // becomes APPROVED, and a UEI event whose expiration date moves later are the completed work. Event types are matched by
  // name (word match), since the event log stores the type text. Parameterized; the grant ids are bound values.
  grantProgressCounts(grantIds: number[], now: Date = new Date()): GrantProgressCounts {
    const counts: GrantProgressCounts = { paasCompleted: 0, nccsCompleted: 0, sf425Completed: 0, ueisRenewed: 0 };
    const ids = [...new Set(grantIds)].filter((id) => Number.isInteger(id));
    if (ids.length === 0) return counts;
    const to = now.toISOString();
    const from = new Date(now.getTime() - GRANT_PROGRESS_DAYS * 24 * 60 * 60 * 1000).toISOString();
    // AB#ST-003, criterion 2: grant history may be keyed "g-<id>" or by the bare number, so both forms of each grant id are matched.
    const recordIds = ids.flatMap((id) => [grantRecordId(id), String(id)]);
    const rows = this.db
      .prepare(
        `SELECT event_type AS eventType, old_value AS oldValue, new_value AS newValue FROM event_log
         WHERE record_type = 'grant' AND record_id IN (${recordIds.map(() => '?').join(', ')}) AND created_at >= ? AND created_at <= ?`
      )
      .all(...recordIds, from, to) as unknown as { eventType: string; oldValue: string; newValue: string }[];
    const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
    for (const r of rows) {
      const type = r.eventType.trim();
      const oldText = r.oldValue.trim();
      const newText = r.newValue.trim();
      const oldStatus = oldText.toUpperCase();
      const newStatus = newText.toUpperCase();
      if (/\bPAA\b/i.test(type) && newStatus === 'COMPLETE' && oldStatus !== 'COMPLETE') counts.paasCompleted += 1;
      else if (/\bNCC\b/i.test(type) && newStatus === 'COMPLETE' && oldStatus !== 'COMPLETE') counts.nccsCompleted += 1;
      else if (/\bSF-?425\b/i.test(type) && newStatus === 'APPROVED' && oldStatus !== 'APPROVED') counts.sf425Completed += 1;
      else if (/\bUEI\b/i.test(type) && isDate(oldText) && isDate(newText) && newText > oldText) counts.ueisRenewed += 1;
    }
    return counts;
  }

  // AB#ST-008, criteria 1-2 (FR-GRT-01, FR-GEN-05): every active grant alert with the day it became active (yyyy-mm-dd, empty
  // when unknown). The Grants metric tiles count these per grant; parameterized, no input is read here.
  // AB#FIX-02, criterion 1: read from GMPA_ALERT joined to GMPA_ALERT_TYPE. One entry per grant and alert; the earliest day kept.
  listActiveGrantAlerts(): { grantId: number; alert: string; since: string }[] {
    const byKey = new Map<string, { grantId: number; alert: string; since: string }>();
    for (const r of this.activeAlertRows()) {
      const key = JSON.stringify([r.grantId, r.alert]);
      const prev = byKey.get(key);
      if (prev === undefined) byKey.set(key, { grantId: r.grantId, alert: r.alert, since: r.since });
      else if (r.since !== '' && (prev.since === '' || r.since < prev.since)) prev.since = r.since;
    }
    return [...byKey.values()];
  }

  // AB#FIX-02, criterion 1 (FR-ALR-01, TR-DAT-08): the active alerts, read from GMPA_ALERT joined to GMPA_ALERT_TYPE (the rows the
  // nightly alert refresh writes). The alert is the type name (as sf425ReportTiles reads it). A grant holds every active alert whose
  // GRANT_FAIN is its FAIN (AB#P-06, criterion 8): the grant-level rows (documentNumber ''), whatever their subject kind, and the
  // SF-425 and document alerts on its document numbers (grant budgets and SF-425 reports).
  // Active: the refresh deletes an alert it no longer calculates (see nightlyAlertRefresh.ts, the cleared alerts), so every stored row
  // is active. since is the day raised (yyyy-mm-dd, empty when unknown). grantIds limits the result when given. Empty until the
  // refresh has created the tables. Parameterized; the ids are bound values.
  // grantScope (AB#PAM-10, criterion 3) is a grant id subquery with its bound values, used instead of a list of ids.
  private activeAlertRows(
    grantIds?: number[],
    grantScope?: { sql: string; params: unknown[] }
  ): { grantId: number; alert: string; documentNumber: string; since: string }[] {
    if (!this.alertTablesExist()) return [];
    const ids = grantIds === undefined ? undefined : [...new Set(grantIds)].filter((id) => Number.isInteger(id));
    if (ids !== undefined && ids.length === 0) return [];
    const params: unknown[] = ids ?? grantScope?.params ?? [];
    const scope = (column: string) => {
      if (ids !== undefined) return ` AND ${column} IN (${ids.map(() => '?').join(', ')})`;
      return grantScope === undefined ? '' : ` AND ${column} IN (${grantScope.sql})`;
    };
    // AB#P-06, criterion 8: a document alert of the refresh with a composite subject key ("<FAIN> <document number>", the drawdown
    // rules) is read by the document query below, not as a grant-level row, so each one is listed once with its document number.
    const byFain = this.db
      .prepare(
        `SELECT g.id AS grantId, t.NAME AS alert, '' AS documentNumber, a.RAISED_AT AS raisedAt
         FROM GMPA_ALERT a
         JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE
         JOIN grant_record g ON g.fain = a.GRANT_FAIN
         WHERE NOT (a.SUBJECT_KIND = 'DOCUMENT' AND SUBSTR(a.SUBJECT_KEY, 1, LENGTH(a.GRANT_FAIN) + 1) = a.GRANT_FAIN || ' ')${scope('g.id')}
         ORDER BY a.ID`
      )
      .all(...params) as unknown as { grantId: number; alert: string; documentNumber: string; raisedAt: string }[];
    // AB#P-06, criterion 8 (FR-ALR-01): a document alert stored with the subject key "<FAIN> <document number>" and its FAIN is
    // read against the grant of that FAIN and its document number (the grant's budget documents), so the alert shows on the grant,
    // its Grants Alerts column, Home and its document lines, and the document number is kept with it.
    const byFainDocument = this.db
      .prepare(
        `SELECT DISTINCT g.id AS grantId, t.NAME AS alert, TRIM(d.document_number) AS documentNumber, a.RAISED_AT AS raisedAt
         FROM GMPA_ALERT a
         JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE
         JOIN grant_record g ON g.fain = a.GRANT_FAIN
         JOIN grant_document_budget d ON d.grant_id = g.id AND a.SUBJECT_KEY = g.fain || ' ' || TRIM(d.document_number)
         WHERE a.SUBJECT_KIND = 'DOCUMENT' AND a.GRANT_FAIN IS NOT NULL${scope('g.id')}`
      )
      .all(...params) as unknown as { grantId: number; alert: string; documentNumber: string; raisedAt: string }[];
    const byDocument = this.db
      .prepare(
        `SELECT d.grant_id AS grantId, t.NAME AS alert, a.SUBJECT_KEY AS documentNumber, a.RAISED_AT AS raisedAt
         FROM GMPA_ALERT a
         JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE
         JOIN (SELECT grant_id, document_number FROM grant_document_budget
               UNION SELECT grant_id, document_number FROM grant_ffr_report) d ON d.document_number = a.SUBJECT_KEY
         -- A document number can repeat across grants: the alert belongs only to the grant with the alert's FAIN.
         JOIN grant_record g ON g.id = d.grant_id AND g.fain = a.GRANT_FAIN
         WHERE a.SUBJECT_KIND IN ('SF425', 'DOCUMENT')${scope('d.grant_id')}
         ORDER BY a.ID`
      )
      .all(...params) as unknown as { grantId: number; alert: string; documentNumber: string; raisedAt: string }[];
    return [...byFain, ...byDocument, ...byFainDocument]
      .map((r) => ({
        grantId: Number(r.grantId),
        alert: String(r.alert),
        documentNumber: String(r.documentNumber ?? '').trim(),
        since: String(r.raisedAt ?? '').trim().slice(0, 10),
      }))
      .sort((x, y) => x.grantId - y.grantId || x.alert.localeCompare(y.alert) || x.documentNumber.localeCompare(y.documentNumber));
  }

  // AB#PAM-10, round 2 (NFR-PRF): the distinct active alert names of one grant, read with the grant id bound in SQL (the
  // Grant Detail right rail), so the page does not load every grant's alerts.
  listActiveAlertNamesOfGrant(grantId: number): string[] {
    return [...new Set(this.activeAlertRows([grantId]).map((a) => a.alert))];
  }

  // AB#PAM-10, criteria 3 and 5 (FR-REC-03): the grants of one recipient, by its exact name and, when given, its exact UEI, as a
  // grant id subquery with its bound values. Recipients with the same name and different UEIs are kept apart.
  private recipientGrantScope(name: string, uei?: string): { sql: string; params: unknown[] } {
    const where = this.grantWhere({ status: [], exactRecipient: name, exactUei: uei });
    return { sql: `SELECT g.id AS id FROM grant_record g WHERE ${where.where}`, params: where.params };
  }

  // AB#PAM-10, criterion 3 (FR-REC-03): how many grants a recipient has (every status), and the first of them by FAIN then id (the grant
  // the summary card reads). Counted and selected in SQL; no grant list is read. A blank name has no grants.
  recipientGrantSummary(name: string, uei?: string): { count: number; firstGrantId: number | undefined } {
    if (name.trim() === '') return { count: 0, firstGrantId: undefined };
    return this.readTransaction(() => {
      const scope = this.recipientGrantScope(name, uei);
      const count = this.db
        .prepare(`SELECT COUNT(*) AS n FROM (${scope.sql})`)
        .get(...scope.params) as unknown as { n: number } | undefined;
      const first = this.db
        .prepare(`SELECT g.id AS id FROM grant_record g WHERE g.id IN (${scope.sql}) ORDER BY g.fain, g.id LIMIT 1`)
        .get(...scope.params) as unknown as { id: number } | undefined;
      return { count: Number(count?.n ?? 0), firstGrantId: first === undefined ? undefined : Number(first.id) };
    });
  }

  // AB#PAM-10, criterion 3 (FR-REC-03): the distinct alert names of every grant of one recipient (the Alert filter choices), read in SQL.
  listRecipientAlertNames(name: string, uei?: string): string[] {
    if (name.trim() === '') return [];
    return this.readTransaction(() =>
      [...new Set(this.activeAlertRows(undefined, this.recipientGrantScope(name, uei)).map((a) => a.alert))].sort((x, y) => x.localeCompare(y))
    );
  }

  // AB#FIX-02, criterion 1: the nightly refresh creates GMPA_ALERT and GMPA_ALERT_TYPE; reads return nothing until both exist.
  private alertTablesExist(): boolean {
    return this.hasTable('GMPA_ALERT') && this.hasTable('GMPA_ALERT_TYPE');
  }

  // AB#FIX-02, criterion 1: the active alert names of one application number (PAA or NCC) of a grant, from GMPA_ALERT
  // (subject kind APPLICATION, on the grant's FAIN). Parameterized.
  private applicationAlerts(grantId: number, applicationNumber: string): string[] {
    if (!this.alertTablesExist()) return [];
    const rows = this.db
      .prepare(
        `SELECT t.NAME AS alert FROM GMPA_ALERT a JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE
         WHERE a.SUBJECT_KIND = 'APPLICATION' AND a.SUBJECT_KEY = ?
           AND a.GRANT_FAIN IN (SELECT g.fain FROM grant_record g WHERE g.id = ?)
         ORDER BY a.ID`
      )
      .all(applicationNumber, grantId) as unknown as { alert: string }[];
    return [...new Set(rows.map((a) => String(a.alert)))];
  }

  // AB#ST-010, criterion 1-2 (FR-GEN-09): the grant ids and portfolio of each not-closed grant that carries the record's
  // value. Closed grants are left out, as in the Grants grid (listGrants), so the Summary card and the grid agree.
  groupRecordGrants(kind: GroupRecordKind, value: string): { id: number; portfolio: string }[] {
    return this.db
      .prepare(
        `SELECT id, portfolio FROM grant_record WHERE ${GROUP_RECORD_COLUMNS[kind]} = ? AND UPPER(TRIM(status)) NOT IN ('CLOSED', 'C') ORDER BY id`
      )
      .all(value) as unknown as { id: number; portfolio: string }[];
  }

  // ST-011 AC2: grantor-side assignments of a grant, with ids, for the Edit Grantor Assignment form.
  listGrantorAssignments(grantId: number): (Assignment & { id: number; roles: string[] })[] {
    const rows = this.db
      .prepare(
        `SELECT id, role, name, phone, email, start_date AS startDate, end_date AS endDate
         FROM grant_assignment WHERE grant_id = ? ORDER BY id`
      )
      .all(grantId) as unknown as (Assignment & { id: number })[];
    // ST-025 criterion 2: roles may be comma-separated. Keep rows holding a grantor role;
    // `role` is the first grantor role and `roles` lists every stored role.
    const grantorRoles = ['GMS', 'GMO', 'PO', 'PAO'];
    return rows.flatMap((r) => {
      const roles = parseRoles(r.role);
      const role = roles.find((x) => grantorRoles.includes(x));
      return role === undefined ? [] : [{ ...r, role, roles }];
    });
  }

  // ST-011 AC2: saves grantor assignment edits to the PAM database (no upstream call is made).
  // Returns errors keyed by "<id>" or null when saved.
  // AB#ST-009, criterion 1: the actor (signed-in user name) is recorded with the history rows; empty means "System".
  // AB#FIX-07, criterion 2 (FR-ASG-01): each edit carries the user's action for its row. "Change" writes the submitted values,
  // "Remove" deletes the row, "Keep" (or no action) leaves the row as it is. Every change is recorded in the grant history and
  // the event log, with the old value and the new value (no new value for a removed row).
  updateGrantorAssignments(
    grantId: number,
    edits: { id: number; name: string; phone: string; email: string; startDate: string; endDate: string; action?: string }[],
    actor: string = ''
  ): Record<string, string> | null {
    const valid = new Set(this.listGrantorAssignments(grantId).map((a) => a.id));
    const errors: Record<string, string> = {};
    // Empty string or a real calendar date in yyyy-mm-dd.
    const date = { test: (s: string) => {
      if (s === '') return true;
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
      if (!m) return false;
      const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
      return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
    } };
    if (edits.length === 0) return { form: 'Nothing to save.' };
    for (const e of edits) {
      const name = e.name.trim();
      const email = e.email.trim();
      // "<id>" holds the message; "<id>.<field>" names the field it belongs to (for the form).
      const fail = (field: string, msg: string) => {
        errors[String(e.id)] = msg;
        errors[`${e.id}.${field}`] = msg;
      };
      if (!valid.has(e.id)) errors[String(e.id)] = 'Assignment not found.';
      // AB#FIX-07, criterion 2: a Keep row changes nothing and a Remove row is deleted, so their submitted values are not checked.
      else if (e.action === 'Keep' || e.action === 'Remove') continue;
      else if (name === '' || name.length > 200) fail('name', 'Enter a name of up to 200 characters.');
      else if (email !== '' && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) fail('email', 'Enter a valid email address.');
      else if (e.phone.trim().length > 30 || !/^[0-9+()\-.\sx]*$/.test(e.phone.trim())) fail('phone', 'Enter a valid phone number.');
      else if (!date.test(e.startDate.trim())) fail('start', 'Enter dates as yyyy-mm-dd.');
      else if (!date.test(e.endDate.trim())) fail('end', 'Enter dates as yyyy-mm-dd.');
      else if (e.startDate.trim() !== '' && e.endDate.trim() !== '' && e.endDate.trim() < e.startDate.trim()) fail('end', 'End date must not be before start date.');
    }
    if (Object.keys(errors).length > 0) return errors;
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      const upd = this.db.prepare(
        'UPDATE grant_assignment SET name = ?, phone = ?, email = ?, start_date = ?, end_date = ?, updated_at = ? WHERE id = ? AND grant_id = ?'
      );
      const del = this.db.prepare('DELETE FROM grant_assignment WHERE id = ? AND grant_id = ?');
      // The stored values before any change, so the history shows what was changed.
      const before = new Map(this.listGrantorAssignments(grantId).map((a) => [a.id, a]));
      // AB#FIX-07, criterion 2: Change writes the submitted values, Remove deletes the row, Keep leaves the row as it is.
      for (const e of edits) {
        if (e.action === 'Keep' || !before.has(e.id)) continue;
        if (e.action === 'Remove') del.run(e.id, grantId);
        else upd.run(e.name.trim(), e.phone.trim(), e.email.trim(), e.startDate.trim(), e.endDate.trim(), now, e.id, grantId);
      }
      // ST-017 AC1: Edit GMS / GMO Assignment events carry old and new values.
      const show = (a: { name: string; phone: string; email: string; startDate: string; endDate: string }) =>
        `${a.name}; ${a.phone}; ${a.email}; ${a.startDate} - ${a.endDate}`;
      // AB#ST-009, criterion 1: the old and new values of every changed assignment row, kept on the history row.
      const changedOld: string[] = [];
      const changedNew: string[] = [];
      for (const e of edits) {
        const old = before.get(e.id);
        if (!old || e.action === 'Keep') continue;
        const removed = e.action === 'Remove';
        const next = { name: e.name.trim(), phone: e.phone.trim(), email: e.email.trim(), startDate: e.startDate.trim(), endDate: e.endDate.trim() };
        if (!removed && show(old) === show(next)) continue;
        // AB#FIX-07, criterion 2: a removed row is recorded with its old value and an empty new value.
        const newText = removed ? '' : show(next);
        changedOld.push(show(old));
        changedNew.push(removed ? 'Removed' : show(next));
        for (const role of (old.roles ?? parseRoles(old.role)).filter((x) => x === 'GMS' || x === 'GMO')) {
          this.recordEvent({
            recordType: 'grant', recordId: grantRecordId(grantId),
            eventTypeId: role === 'GMS' ? EVENT_TYPE_EDIT_GMS : EVENT_TYPE_EDIT_GMO,
            eventType: `Edit ${role} Assignment`, oldValue: show(old), newValue: newText, user: actor,
          });
        }
      }
      this.writeGrantHistory(grantId, 'Grantor Assignment Edited', now, actor, 'Assignment', changedOld.join(' | '), changedNew.join(' | '));
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return null;
  }

  // Home dashboard: undecided payment requests whose owner email is the signed-in user's, most recently received first
  // (the Home panel sorts them oldest first).
  // AB#ST-029, criterion 1 (PERM-26): scoped by the request's owner email, not by the grant's assignments.
  // AB#ST-002, criterion 1 (BR-MPA-20): My Assigned Payment Requests = undecided requests whose owner list contains the email.
  listAssignedPaymentRequests(userEmail: string, now: Date = new Date()): PaymentRequestRow[] {
    const email = userEmail.trim().toLowerCase();
    if (email === '') return [];
    // AB#ST-029, criterion 1: read from PAM_WF_PAYMENT_REQUEST; the owners are its ASSIGNED_EMAILS.
    return this.paymentRequestWorkflowRows()
      .filter((r) => r.ownerEmails.some((o) => o.toLowerCase() === email))
      // AB#ST-002, criterion 1 (BR-MPA-05): decided requests (recorded decision or decided status) are left out.
      .filter((r) => !isDecidedRequest({ status: r.status, decision: r.decision }))
      .map((r) => {
        const q = this.paymentQueueRowFor(r, now);
        // AB#ST-025 criteria 1-5: alert tags of undecided requests, shown on Home.
        return {
          id: q.id,
          requestNumber: q.requestNumber,
          alert: q.alert,
          fain: q.fain,
          recipient: q.recipient,
          receivedDate: q.receivedDate,
          dueDate: q.dueDate,
          alertTags: q.alertTags ?? [],
        };
      });
  }

  // AB#ST-025 / BR-MPA-70: alert tags of one payment request. The status and due time come from the MPA workflow
  // record (PAM_WF_PAYMENT_REQUEST) when it holds the request; otherwise the grant-level row values are used.
  // AB#ST-013, criterion 1 (FR-ALR-02): calculated at `now` on every read from the due time and status; the nightly
  // alert refresh (GMPA_ALERT) is not used for payment request alerts.
  private paymentRequestAlertTagsFor(requestRef: string, decision: string, dueDate: string, now: Date): string[] {
    let status = '';
    let dueAt = dueDate;
    if (this.hasTable('PAM_WF_PAYMENT_REQUEST')) {
      // The DUE_AT column is read only when the deployed table has it (older tables fall back to the grant-level due date).
      const wf = this.db
        .prepare(`SELECT COALESCE(STATUS, '') AS status, ${this.blankIfMissing('PAM_WF_PAYMENT_REQUEST', 'DUE_AT')} AS dueAt FROM PAM_WF_PAYMENT_REQUEST WHERE REQUEST_REF = ? ORDER BY ID LIMIT 1`)
        .get(requestRef) as unknown as { status: string; dueAt: string } | undefined;
      if (wf) {
        status = wf.status;
        dueAt = wf.dueAt !== '' ? wf.dueAt : dueDate;
      }
    }
    return paymentRequestAlertTags({ status, decision: decision ?? '', dueAt }, now);
  }

  // AB#ST-039, criterion 1 (TR-ARC-03): a read-only screen runs its queries in a read-only transaction. The handle is put in
  // query_only mode for the duration, so SQLite refuses any write made inside it. A nested call joins the outer read transaction.
  private readDepth = 0;
  private readTransaction<T>(fn: () => T): T {
    if (this.readDepth > 0) return fn();
    this.db.exec('BEGIN');
    this.db.exec('PRAGMA query_only = ON');
    this.readDepth += 1;
    let ok = false;
    try {
      const result = fn();
      ok = true;
      return result;
    } finally {
      this.readDepth -= 1;
      this.db.exec('PRAGMA query_only = OFF');
      this.db.exec(ok ? 'COMMIT' : 'ROLLBACK');
    }
  }

  // ST-010: payment requests of the user's grants for the Payment Requests Queue, most recently received first.
  // AB#ST-039, criterion 1: read in a read-only transaction.
  listPaymentRequestQueue(userEmail: string, now: Date = new Date()): PaymentQueueRow[] {
    const email = userEmail.trim().toLowerCase();
    if (email === '') return [];
    return this.readTransaction(() => this.paymentRequestQueueRows(email, now));
  }

  // AB#ST-039, criterion 1 (TR-ARC-03): one page of the Payment Requests Queue (Request IDs, most recently received first),
  // with the total number of Request IDs. Read in a read-only transaction.
  listPaymentRequestQueuePage(userEmail: string, page: GridPage, now: Date = new Date()): PagedRows<PaymentQueueRow> {
    const email = userEmail.trim().toLowerCase();
    if (email === '') return { rows: [], total: 0 };
    return this.readTransaction(() => ({
      rows: this.paymentRequestQueueRows(email, now, page),
      total: this.paymentRequestQueueTotal(email),
    }));
  }

  // AB#ST-029, criterion 2: every payment request for the Payment Requests Queue and the request pages (no row-level
  // restriction by assignment, as on the other pages). Read-only; the query has no parameters.
  // AB#ST-039, criterion 1: read in a read-only transaction.
  listAllPaymentRequestQueue(now: Date = new Date()): PaymentQueueRow[] {
    return this.readTransaction(() => this.paymentRequestQueueRows(undefined, now));
  }

  // AB#ST-039, criterion 1 (TR-ARC-03): the paged form of listAllPaymentRequestQueue. Read in a read-only transaction.
  listAllPaymentRequestQueuePage(page: GridPage, now: Date = new Date()): PagedRows<PaymentQueueRow> {
    return this.readTransaction(() => ({
      rows: this.paymentRequestQueueRows(undefined, now, page),
      total: this.paymentRequestQueueTotal(undefined),
    }));
  }

  // AB#ST-029, criterion 1: the grant assignment of an email on one grant (the queue and Detail scope).
  private grantAssignedTo(grantId: number, email: string): boolean {
    return !!this.db
      .prepare('SELECT 1 AS x FROM grant_assignment a WHERE a.grant_id = ? AND LOWER(TRIM(a.email)) = ? LIMIT 1')
      .get(grantId, email);
  }

  // AB#ST-029, criterion 2 (PERM): a request is in a user's queue when the user is one of its owners or is assigned to one of
  // its grants. Each request is checked on its own, so a row outside the user's scope is never returned.
  private inQueueScope(r: PaymentWorkflowRow, email: string): boolean {
    if (r.ownerEmails.some((o) => o.toLowerCase() === email)) return true;
    return this.grantsForDocument(r.documentNumber).some((g) => this.grantAssignedTo(g.grantId, email));
  }

  // The requests of the queue: every request when no email is given, otherwise the requests in that user's scope.
  private paymentRequestsInScope(email: string | undefined): PaymentWorkflowRow[] {
    const rows = this.paymentRequestWorkflowRows();
    return email === undefined ? rows : rows.filter((r) => this.inQueueScope(r, email));
  }

  // Number of distinct Request IDs in the queue scope.
  private paymentRequestQueueTotal(email: string | undefined): number {
    return this.paymentRequestsInScope(email).length;
  }

  // Queue rows; limited to grants assigned to the email when one is given (undefined: every grant). With a page, the rows of
  // only that page's Request IDs are read, in page order.
  private paymentRequestQueueRows(email: string | undefined, now: Date, page?: GridPage): PaymentQueueRow[] {
    // AB#ST-039, criterion 1: a page is cut from the scoped requests, most recently received first.
    let rows = this.paymentRequestsInScope(email);
    if (page !== undefined) {
      const p = normalizePage(page);
      rows = rows.slice(p.offset, p.offset + p.limit);
    }
    return rows.map((r) => this.paymentQueueRowFor(r, now));
  }

  // AB#ST-029, criteria 1-2 (FR-MPA-03, FR-MPA-04): one Payment Requests Queue row of a request. Its FAIN, recipient and grant
  // values come from the grants of its routed document number; its owners are the routed owners (ASSIGNED_EMAILS), or the GMS
  // and GMO names of its grants when no owner is stored. Decision values and alert tags come from the same table.
  private paymentQueueRowFor(r: PaymentWorkflowRow, now: Date): PaymentQueueRow {
    const grants = this.grantsForDocument(r.documentNumber);
    const namesStmt = this.db.prepare(
      "SELECT DISTINCT name FROM grant_assignment WHERE grant_id = ? AND (',' || REPLACE(role, ' ', '') || ',') LIKE ? ORDER BY name"
    );
    const roleNames = (role: string): string[] =>
      grants.flatMap((g) => (namesStmt.all(g.grantId, `%,${role},%`) as unknown as { name: string }[]).map((x) => x.name));
    const gms = uniqueText(roleNames('GMS')).join(', ');
    const gmo = uniqueText(roleNames('GMO')).join(', ');
    // ST-010 AC2/AC5: a Request ID can carry more than one FAIN; FAINs and recipients are joined, each kept on its own too.
    const fainValues = uniqueText(grants.map((g) => g.fain));
    const recipientValues = uniqueText(grants.map((g) => g.recipient));
    const first = grants[0];
    return {
      id: r.id,
      requestNumber: r.requestNumber,
      alert: '',
      decision: r.decision,
      decisionBy: r.decisionBy,
      decisionOn: r.decisionOn,
      fain: fainValues.join(', '),
      recipient: recipientValues.join(', '),
      // AB#ST-003, criterion 1: each value links to its own record.
      fainValues,
      recipientValues,
      portfolio: first?.portfolio ?? '',
      region: first?.region ?? '',
      grantProgram: first?.grantProgram ?? '',
      programOffice: first?.programOffice ?? '',
      gsModule: first?.gsModule ?? '',
      gms,
      gmo,
      owners: r.ownerEmails.length > 0 ? r.ownerEmails.join(', ') : [gms, gmo].filter((n) => n !== '').join(', '),
      receivedDate: r.receivedAt.slice(0, 10),
      dueDate: r.dueAt,
      // AB#ST-025 criteria 1-5: alert tags of undecided requests, shown on the queue.
      alertTags: this.paymentRequestAlertTagsFor(r.requestNumber, r.decision, r.dueAt, now),
    };
  }

  // AB#ST-029, criterion 1 (FR-MPA-03, FR-HOME-02): every payment request, read from PAM_WF_PAYMENT_REQUEST (the table the intake,
  // routing, decision, queue, Home and Detail share). Most recently received first.
  private paymentRequestWorkflowRows(): PaymentWorkflowRow[] {
    if (!this.hasTable('PAM_WF_PAYMENT_REQUEST')) return [];
    const t = 'PAM_WF_PAYMENT_REQUEST';
    const rows = this.db
      .prepare(
        `SELECT ID AS id, REQUEST_REF AS requestNumber, COALESCE(STATUS, '') AS status,
                ${this.blankIfMissing(t, 'ROUTED_DOCUMENT_NUMBER')} AS documentNumber,
                ${this.blankIfMissing(t, 'ASSIGNED_EMAILS')} AS assigned,
                ${this.blankIfMissing(t, 'DUE_AT')} AS dueAt,
                COALESCE(RECEIVED_AT, '') AS receivedAt,
                ${this.blankIfMissing(t, 'DECISION_USER')} AS decisionBy,
                ${this.blankIfMissing(t, 'DECISION_AT')} AS decisionOn
         FROM PAM_WF_PAYMENT_REQUEST
         WHERE REQUEST_REF IS NOT NULL AND REQUEST_REF <> ''
         ORDER BY RECEIVED_AT DESC, ID DESC`
      )
      .all() as unknown as {
        id: number;
        requestNumber: string;
        status: string;
        documentNumber: string;
        assigned: string;
        dueAt: string;
        receivedAt: string;
        decisionBy: string;
        decisionOn: string;
      }[];
    return rows.map((r) => {
      const status = String(r.status ?? '').trim();
      return {
        id: Number(r.id),
        requestNumber: String(r.requestNumber),
        status,
        // A decided request records its status (Approved, Rejected, Cancelled, Return of Funds) as its decision.
        decision: DECIDED_STATUSES.includes(status) ? status : '',
        decisionBy: r.decisionBy ?? '',
        decisionOn: r.decisionOn ?? '',
        documentNumber: (r.documentNumber ?? '').trim(),
        receivedAt: r.receivedAt ?? '',
        dueAt: r.dueAt ?? '',
        ownerEmails: uniqueText((r.assigned ?? '').split(';')),
      };
    });
  }

  // AB#ST-007, criterion 1 (BR-MPA-10) / AB#ST-029: the grants of a routed document number, from the document number lists PAM
  // holds (budgets, alerts, FFR reports, Upstream loads) and the PMS financial lines of the grant. In grant ID order.
  private grantsForDocument(documentNumber: string): PaymentGrantRef[] {
    if (documentNumber === '' || !this.hasTable('grant_record')) return [];
    const sources = ['grant_document_budget', 'grant_ffr_report', 'grant_upstream_document', 'grant_pms_fco_line']
      .filter((t) => this.hasTable(t))
      .map((t) => `SELECT grant_id AS grantId FROM ${t} WHERE document_number = ?`);
    // AB#FIX-02, criterion 1: an SF-425 or document alert of the nightly refresh (GMPA_ALERT) links its grant (by FAIN) to the document.
    if (this.alertTablesExist()) {
      sources.push(
        "SELECT g.id AS grantId FROM GMPA_ALERT a JOIN grant_record g ON g.fain = a.GRANT_FAIN WHERE a.SUBJECT_KIND IN ('SF425', 'DOCUMENT') AND a.SUBJECT_KEY = ?"
      );
    }
    if (sources.length === 0) return [];
    const ids = sources.join(' UNION ');
    return this.db
      .prepare(
        `SELECT g.id AS grantId, g.fain AS fain, COALESCE(g.recipient, '') AS recipient, COALESCE(g.portfolio, '') AS portfolio,
                COALESCE(g.region, '') AS region, COALESCE(g.grant_program, '') AS grantProgram,
                COALESCE(g.program_office, '') AS programOffice, COALESCE(g.gs_module, '') AS gsModule
         FROM grant_record g WHERE g.id IN (${ids}) ORDER BY g.id`
      )
      .all(...sources.map(() => documentNumber)) as unknown as PaymentGrantRef[];
  }

  // ST-012 (FR-MPA-04): grant lines of one Request ID, limited to grants assigned to the user (same scope as the queue).
  // Owner emails are the GMS and GMO assignments of each grant.
  listPaymentRequestGrants(userEmail: string, requestNumber: string): PaymentRequestGrantLine[] {
    const email = userEmail.trim().toLowerCase();
    if (email === '') return [];
    return this.paymentRequestGrantLines(requestNumber, email);
  }

  // AB#ST-029, criterion 2: grant lines of one Request ID with no assignment restriction (Payment Request Detail page).
  listAllPaymentRequestGrants(requestNumber: string): PaymentRequestGrantLine[] {
    return this.paymentRequestGrantLines(requestNumber, undefined);
  }

  // Grant lines of one Request ID; limited to grants assigned to the email when one is given (undefined: every grant).
  private paymentRequestGrantLines(requestNumber: string, email: string | undefined): PaymentRequestGrantLine[] {
    // AB#ST-029, criterion 2 / AB#ST-012, criterion 3: the grants of the request's routed document number (PAM_WF_PAYMENT_REQUEST).
    const request = this.paymentRequestWorkflowRows().find((r) => r.requestNumber === requestNumber);
    if (!request) return [];
    const ownersStmt = this.db.prepare(
      "SELECT DISTINCT TRIM(email) AS e FROM grant_assignment WHERE grant_id = ? AND TRIM(email) <> '' AND ((',' || REPLACE(role, ' ', '') || ',') LIKE '%,GMS,%' OR (',' || REPLACE(role, ' ', '') || ',') LIKE '%,GMO,%') ORDER BY e"
    );
    const lines: PaymentRequestGrantLine[] = [];
    for (const g of this.grantsForDocument(request.documentNumber)) {
      if (email !== undefined && !this.grantAssignedTo(g.grantId, email)) continue;
      lines.push({
        grantId: g.grantId,
        fain: g.fain,
        recipient: g.recipient,
        grantProgram: g.grantProgram,
        programOffice: g.programOffice,
        documentNumber: request.documentNumber,
        ownerEmails: (ownersStmt.all(g.grantId) as unknown as { e: string }[]).map((x) => x.e),
      });
    }
    return lines;
  }

  // AB#ST-009, criterion 1 (NFR-AUD-01): one grant history row with its user (empty actor: "System"), time, changed field,
  // old value and new value. Parameterized.
  private writeGrantHistory(
    grantId: number,
    event: string,
    createdAt: string,
    actor: string,
    field: string,
    oldValue: string,
    newValue: string
  ): void {
    this.db
      .prepare('INSERT INTO grant_history (grant_id, event, created_at, user_name, field, old_value, new_value) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(grantId, event, createdAt, actor.trim() || 'System', field, oldValue, newValue);
  }

  private hasTable(name: string): boolean {
    return !!this.db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
  }

  private hasColumn(table: string, column: string): boolean {
    return (this.db.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[]).some((c) => c.name === column);
  }

  close(): void {
    this.db.close();
  }

  // ST-012 criterion 2 / 3: workflow values of a payment request, keyed by its Request ID (REQUEST_REF).
  // Undefined when the MPA intake has not stored the request (its tables are created by the intake).
  getPaymentRequestWorkflow(requestRef: string): PaymentRequestWorkflow | undefined {
    if (!this.hasTable('PAM_WF_PAYMENT_REQUEST')) return undefined;
    const t = 'PAM_WF_PAYMENT_REQUEST';
    const row = this.db
      .prepare(
        `SELECT STATUS AS status, ${this.blankIfMissing(t, 'REQUESTED_AMOUNT')} AS requestedAmount,
                ${this.blankIfMissing(t, 'ASSIGNED_EMAILS')} AS assigned,
                ${this.blankIfMissing(t, 'REQUEST_REASON')} AS requestReason,
                ${this.blankIfMissing(t, 'OTHER_DETAIL')} AS otherDetail,
                ${this.blankIfMissing(t, 'SUBACCOUNT_NUMBER')} AS subaccountNumber,
                ${this.blankIfMissing(t, 'PAYEE_ACCOUNT_NUMBER')} AS payeeAccountNumber
         FROM PAM_WF_PAYMENT_REQUEST WHERE REQUEST_REF = ? ORDER BY ID LIMIT 1`
      )
      .get(requestRef) as unknown as {
        status: string; requestedAmount: string; assigned: string; requestReason: string; otherDetail: string;
        subaccountNumber: string; payeeAccountNumber: string;
      } | undefined;
    if (!row) return undefined;
    const owners = [...new Set(row.assigned.split(';').map((e) => e.trim()).filter((e) => e !== ''))];
    return {
      status: row.status ?? '',
      requestedAmount: row.requestedAmount ?? '',
      ownerEmails: owners,
      requestReason: row.requestReason ?? '',
      otherDetail: row.otherDetail ?? '',
      subaccountNumber: row.subaccountNumber ?? '',
      payeeAccountNumber: row.payeeAccountNumber ?? '',
    };
  }

  // Columns added after the first release are read only when present (older databases); otherwise an empty value.
  private blankIfMissing(table: string, column: string, prefix = ''): string {
    return this.hasColumn(table, column) ? `COALESCE(${prefix}${column}, '')` : "''";
  }

  // ST-012 AC4: emails received for a payment request from PAM_EMAIL_RECEIVED: the PMS email that created it, and
  // every email explicitly associated with the request (PAM_WF_PAYMENT_REQUEST_EMAIL_RECEIVED, e.g. replies).
  // Matching is by that association only, never by subject text.
  listPaymentRequestReceivedEmails(requestRef: string): PaymentRequestEmail[] {
    if (requestRef.trim() === '' || !this.hasTable('PAM_WF_PAYMENT_REQUEST') || !this.hasTable('PAM_EMAIL_RECEIVED')) return [];
    this.installIntakeLogImmutability();
    const linkTable = 'PAM_WF_PAYMENT_REQUEST_EMAIL_RECEIVED';
    const linked = this.hasTable(linkTable)
      ? `OR e.ID IN (SELECT l.EMAIL_RECEIVED_ID FROM ${linkTable} l JOIN PAM_WF_PAYMENT_REQUEST lr ON lr.ID = l.REQUEST_ID WHERE lr.REQUEST_REF = ?)`
      : '';
    const params = linked === '' ? [requestRef] : [requestRef, requestRef];
    const rows = this.db
      .prepare(
        `SELECT e.ID AS id, e.FROM_ADDRESS AS senderEmail, e.TO_ADDRESSES AS toAddresses, e.CC_ADDRESSES AS ccAddresses,
                e.SUBJECT AS subject, e.BODY_TEXT AS body, e.RECEIVED_AT AS sentAt
         FROM PAM_EMAIL_RECEIVED e
         WHERE e.ID IN (SELECT r.EMAIL_RECEIVED_ID FROM PAM_WF_PAYMENT_REQUEST r WHERE r.REQUEST_REF = ?)
            ${linked}
         ORDER BY e.ID`
      )
      .all(...params) as unknown as ReceivedEmailRow[];
    return rows.map(toReceivedEmail);
  }

  // ST-012 criterion 3: the PMS email the request was created from (its EMAIL_RECEIVED_ID), as received.
  getPaymentRequestOriginalEmail(requestRef: string): PaymentRequestEmail | undefined {
    if (requestRef.trim() === '' || !this.hasTable('PAM_WF_PAYMENT_REQUEST') || !this.hasTable('PAM_EMAIL_RECEIVED')) return undefined;
    this.installIntakeLogImmutability();
    const row = this.db
      .prepare(
        `SELECT e.ID AS id, e.FROM_ADDRESS AS senderEmail, e.TO_ADDRESSES AS toAddresses, e.CC_ADDRESSES AS ccAddresses,
                e.SUBJECT AS subject, e.BODY_TEXT AS body, e.RECEIVED_AT AS sentAt
         FROM PAM_WF_PAYMENT_REQUEST r JOIN PAM_EMAIL_RECEIVED e ON e.ID = r.EMAIL_RECEIVED_ID
         WHERE r.REQUEST_REF = ? ORDER BY r.ID LIMIT 1`
      )
      .get(requestRef) as unknown as ReceivedEmailRow | undefined;
    return row ? toReceivedEmail(row) : undefined;
  }

  // ST-012 AC4: emails sent for a payment request: those logged with its Request ID (routing, reminders, decisions,
  // already-decided replies, recorded through recordPaymentRequestEmailSent). Matching is by that association only,
  // never by subject text. Emails logged against a grant only are not linked to a request.
  listPaymentRequestSentEmails(requestRef: string): PaymentRequestEmail[] {
    if (requestRef.trim() === '') return [];
    const rows = this.db
      .prepare(
        `SELECT id, sender_name AS senderName, sender_email AS senderEmail, to_addresses AS toAddresses,
                cc_addresses AS ccAddresses, subject, body, template_type AS templateType, sent_at AS sentAt
         FROM pam_email_sent WHERE payment_request_ref = ? ORDER BY id`
      )
      .all(requestRef) as unknown as (Omit<PaymentRequestEmail, 'key' | 'direction'> & { id: number })[];
    return rows.map(({ id, ...r }): PaymentRequestEmail => ({ ...r, key: `sent-${id}`, direction: 'Sent' }));
  }

  // ST-012 AC4: logs an email PAM sent for a payment request (routing assignment or dead-letter email).
  // AB#ST-009, criterion 1 (NFR-AUD-01): the log row and a "Sent Email" history event on the request are written in one
  // transaction, with the acting user (empty means "System"), the time, the subject as the new value and the sent email id.
  recordPaymentRequestEmailSent(requestId: number, e: PaymentRequestEmailLog, actor: string = ''): void {
    const row = this.db
      .prepare('SELECT REQUEST_REF AS ref FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?')
      .get(requestId) as unknown as { ref: string | null } | undefined;
    if (!row || !row.ref) throw new Error('Payment request not found.');
    const sentAt = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      this.insertPaymentRequestEmail(row.ref, e, actor, sentAt, e.attachments ?? []);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  // AB#ST-010, criterion 1 (NFR-AUD-02) with ST-028 / BR-EML-03, criterion 1: the outbox entry of a payment request email, written
  // BEFORE the email is sent. It holds the full email and its attachments. completeEmailAudit writes the log row once the send
  // has succeeded; a failed send removes the entry (abandonEmailAudit). Returns the outbox id.
  beginPaymentRequestEmailAudit(requestId: number, e: PaymentRequestEmailLog, actor: string = ''): number {
    const row = this.db
      .prepare('SELECT REQUEST_REF AS ref FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?')
      .get(requestId) as unknown as { ref: string | null } | undefined;
    if (!row || !row.ref) throw new Error('Payment request not found.');
    const now = new Date().toISOString();
    const payload = {
      kind: 'paymentRequest',
      ref: row.ref,
      senderName: e.senderName,
      senderEmail: e.senderEmail,
      to: e.to,
      cc: e.cc,
      subject: e.subject,
      body: e.body,
      html: e.html ?? '',
      templateType: e.templateType,
      testMode: e.testMode,
      actor,
      sentAt: now,
      attachments: (e.attachments ?? []).map((a) => ({
        filename: a.filename,
        contentType: a.contentType,
        contentBase64: Buffer.from(a.content).toString('base64'),
      })),
    };
    const r = this.db
      .prepare("INSERT INTO pam_email_outbox (payload, state, created_at) VALUES (?, 'pending', ?)")
      .run(JSON.stringify(payload), now);
    return Number(r.lastInsertRowid);
  }

  // Writes the log row of a payment request email, its attachments and its "Sent Email" history event. Runs inside the
  // caller's transaction.
  private insertPaymentRequestEmail(
    ref: string,
    e: PaymentRequestEmailLog,
    actor: string,
    sentAt: string,
    attachments: SentEmailAttachment[]
  ): void {
    const sent = this.db
      .prepare(
        `INSERT INTO pam_email_sent (grant_id, recipient, sender_name, sender_email, to_addresses, cc_addresses, bcc_addresses, subject, body, body_html, template_type, test_mode, sent_at, payment_request_ref)
         VALUES (NULL, '', ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(e.senderName, e.senderEmail, e.to.join('; '), e.cc.join('; '), e.subject, e.body, e.html ?? '', e.templateType,
        e.testMode ? 1 : 0, sentAt, ref);
    const emailId = Number(sent.lastInsertRowid);
    // AB#ST-010, criterion 1 (NFR-AUD-02): each attachment is kept with the sent email (filename, content type and bytes).
    const insertAttachment = this.db.prepare(
      'INSERT INTO pam_email_sent_attachment (email_sent_id, file_name, content_type, size_bytes, content) VALUES (?, ?, ?, ?, ?)'
    );
    for (const a of attachments) {
      insertAttachment.run(emailId, a.filename, a.contentType, a.content.byteLength, a.content);
    }
    this.recordPaymentRequestSentEvent(ref, emailId, actor, e.subject, e.templateType);
  }

  // AB#ST-009, criterion 1 (NFR-AUD-01) / AB#ST-012 AC4: a "Sent Email" event on a payment request (record = its Request ID).
  private recordPaymentRequestSentEvent(requestRef: string, emailId: number, actor: string | undefined, subject: string, templateType: string): void {
    this.recordEvent({ recordType: 'paymentRequest', recordId: requestRef, eventTypeId: EVENT_TYPE_SENT_EMAIL,
      eventType: 'Sent Email', user: actor ?? '', field: 'Email', oldValue: '', newValue: subject, comment: templateType, emailId });
  }

  // ST-012 AC5: History of a payment request: events recorded in the event log plus the workflow events of the
  // intake and routing. Each workflow event carries the actor, field, old value and new value stored when it was
  // written; an event whose actor was not stored shows no user (no user is substituted).
  listPaymentRequestHistory(requestRef: string): EventLogEntry[] {
    const logged = this.listEvents('paymentRequest', requestRef, []);
    const t = 'PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY';
    this.installIntakeLogImmutability();
    const workflow = this.hasTable('PAM_WF_PAYMENT_REQUEST') && this.hasTable(t)
      ? (this.db
          .prepare(
            `SELECT h.EVENT_TYPE AS eventType, ${this.blankIfMissing(t, 'ACTOR', 'h.')} AS user,
                    ${this.blankIfMissing(t, 'FIELD', 'h.')} AS field,
                    ${this.blankIfMissing(t, 'OLD_VALUE', 'h.')} AS oldValue,
                    ${this.blankIfMissing(t, 'NEW_VALUE', 'h.')} AS newValue,
                    h.EVENT_AT AS createdAt
             FROM PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY h JOIN PAM_WF_PAYMENT_REQUEST r ON r.ID = h.REQUEST_ID
             WHERE r.REQUEST_REF = ? ORDER BY h.ID`
          )
          .all(requestRef) as unknown as { eventType: string; user: string; field: string; oldValue: string; newValue: string; createdAt: string }[])
      : [];
    const fromWorkflow: EventLogEntry[] = workflow.map((w): EventLogEntry => ({
      recordType: 'paymentRequest', recordId: requestRef, eventTypeId: 0, eventType: w.eventType, user: w.user ?? '',
      field: w.field ?? '', oldValue: w.oldValue ?? '', newValue: w.newValue ?? '', comment: '', createdAt: w.createdAt,
    }));
    return [...logged, ...fromWorkflow].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  }

  // Home dashboard: adds a PAM note to each selected grant that is assigned to the user; returns the count noted.
  addPamNote(userEmail: string, grantIds: number[], note: string, tag: string): number {
    const allowed = new Set(this.listAssignedGrants(userEmail).map((g) => g.id));
    const ids = [...new Set(grantIds)].filter((id) => allowed.has(id));
    if (ids.length === 0) return 0;
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      const ins = this.db.prepare('INSERT INTO grant_note (grant_id, note, tag, created_by, created_at) VALUES (?, ?, ?, ?, ?)');
      for (const id of ids) {
        ins.run(id, note, tag, userEmail.trim().toLowerCase(), now);
        // ST-017 AC1: note events go to the event log (type 1, hidden from the grant History tab by AC2).
        this.recordEvent({ recordType: 'grant', recordId: grantRecordId(id), eventTypeId: EVENT_TYPE_ADD_NOTE,
          eventType: 'Add Note', user: userEmail.trim().toLowerCase(), newValue: note, comment: tag });
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return ids.length;
  }

  listEmailsSent(): { grantId: number | null; subject: string; templateType: string; toAddresses: string; testMode: number }[] {
    return this.db
      .prepare('SELECT grant_id AS grantId, subject, template_type AS templateType, to_addresses AS toAddresses, test_mode AS testMode FROM pam_email_sent ORDER BY id')
      .all() as unknown as { grantId: number | null; subject: string; templateType: string; toAddresses: string; testMode: number }[];
  }

  // AB#ST-007, criterion 2 (FR-GEN-07): the grant record's last change time (ISO); empty when not recorded.
  getGrantUpdatedAt(grantId: number): string {
    const row = this.db.prepare('SELECT updated_at AS d FROM grant_record WHERE id = ?').get(grantId) as unknown as { d: string } | undefined;
    return row?.d ?? '';
  }

  // ST-026: recipient UEI of a grant (empty when unknown).
  getGrantUei(grantId: number): string {
    const row = this.db.prepare('SELECT uei FROM grant_record WHERE id = ?').get(grantId) as unknown as { uei: string } | undefined;
    return row?.uei ?? '';
  }

  // ST-026 AC1: UEI registration expiration date (yyyy-mm-dd, empty when unknown).
  getGrantUeiExpiration(grantId: number): string {
    const row = this.db.prepare('SELECT uei_expiration_date AS d FROM grant_record WHERE id = ?').get(grantId) as unknown as { d: string } | undefined;
    return row?.d ?? '';
  }

  // ST-026 AC1: document number of the active alert that the template (by id) matches on the grant.
  getAlertDocumentNumber(grantId: number, templateId: number): string {
    // AB#FIX-02, criterion 1: the template's alert type matched against the grant's active alerts (GMPA_ALERT).
    const template = this.db
      .prepare('SELECT alert_type AS alertType FROM gmpa_email_template WHERE id = ?')
      .get(templateId) as unknown as { alertType: string } | undefined;
    if (template === undefined) return '';
    const wanted = String(template.alertType).trim().toLowerCase();
    return this.activeAlertRows([grantId]).find((a) => a.documentNumber !== '' && a.alert.trim().toLowerCase() === wanted)?.documentNumber ?? '';
  }

  // ST-026 AC1: budget start/end dates of a document number on the grant.
  listDocumentBudgets(grantId: number, documentNumber: string): { starts: string[]; ends: string[] } {
    const rows = this.db
      .prepare('SELECT budget_start AS s, budget_end AS e FROM grant_document_budget WHERE grant_id = ? AND document_number = ?')
      .all(grantId, documentNumber) as unknown as { s: string; e: string }[];
    return { starts: rows.map((r) => r.s), ends: rows.map((r) => r.e) };
  }

  // ST-026 AC2: overdue SF-425 reports of the grant (not submitted, due before today).
  listOverdueFfrReports(grantId: number, today: string): { awardNumber: string; reportingPeriod: string; reportingFrequency: string; dueDate: string }[] {
    return this.db
      .prepare(
        `SELECT document_number AS awardNumber, reporting_period AS reportingPeriod, reporting_frequency AS reportingFrequency, due_date AS dueDate
         FROM grant_ffr_report WHERE grant_id = ? AND submitted = 0 AND due_date <> '' AND due_date < ? ORDER BY due_date, id`
      )
      .all(grantId, today) as unknown as { awardNumber: string; reportingPeriod: string; reportingFrequency: string; dueDate: string }[];
  }

  // ST-026 data ingestion: write paths for the values behind the ###...### placeholders.
  // The upstream sources (SAM.gov UEI, document budgets, SF-425 reports) call these; all use parameterized queries.
  setGrantUei(grantId: number, uei: string, expirationDate: string): boolean {
    const exp = expirationDate.trim();
    if (exp !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(exp)) throw new Error('Invalid expiration date.');
    const current = this.db.prepare('SELECT uei, uei_expiration_date AS exp FROM grant_record WHERE id = ?')
      .get(grantId) as unknown as { uei: string; exp: string } | undefined;
    if (current === undefined) return false;
    const next = { uei: uei.trim(), exp };
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      // AB#ST-007, criterion 2: a change to the grant record stamps its Last Updated time.
      const changed = Number(this.db.prepare('UPDATE grant_record SET uei = ?, uei_expiration_date = ?, updated_at = ? WHERE id = ?')
        .run(next.uei, exp, now, grantId).changes) > 0;
      // AB#ST-027, criterion 1 (FR-REC-05): the UEI events of the grant are written with the change.
      // AB#PAM-11, criterion 2: the grant_uei history and its current marker are kept by the grant_record triggers (see the constructor).
      // A UEI that became current today is dated today (its start date was not recorded when the trigger added it).
      if (changed && next.uei !== '' && next.uei !== String(current.uei ?? '')) {
        this.db
          .prepare("UPDATE grant_uei SET start_date = ? WHERE grant_id = ? AND uei = ? AND is_current = 1 AND start_date = ''")
          .run(now.slice(0, 10), grantId, next.uei);
      }
      if (changed) {
        this.recordUeiChanges(grantId, { uei: String(current.uei ?? ''), exp: String(current.exp ?? '') }, next, now.slice(0, 10));
      }
      this.db.exec('COMMIT');
      return changed;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  // AB#PAM-11, criterion 2 (FR-REC-03): every UEI a grant has held, the current one first, then the earlier ones newest first.
  // The rows are read by the grant id (parameterized); a grant with no history has none.
  listGrantUeis(grantId: number): { uei: string; startDate: string; isCurrent: boolean }[] {
    const rows = this.db
      .prepare('SELECT uei, start_date AS startDate, is_current AS isCurrent FROM grant_uei WHERE grant_id = ? ORDER BY is_current DESC, start_date DESC, id DESC')
      .all(grantId) as unknown as { uei: string; startDate: string; isCurrent: number }[];
    return rows.map((r) => ({ uei: String(r.uei), startDate: String(r.startDate ?? ''), isCurrent: Number(r.isCurrent) === 1 }));
  }

  // AB#PAM-11, criteria 1 and 4 (FR-GDP-03, FR-GDP-06): the grant financial fields the Grant Summary and Financial Summary show,
  // as recorded. Amounts are null when not recorded; dates are yyyy-mm-dd, empty when not recorded.
  grantFinancialDetails(grantId: number): {
    totalAwardAmount: number | null;
    totalObligated: number | null;
    totalDrawnDown: number | null;
    availableBalance: number | null;
    currentBudgetStart: string;
    currentBudgetEnd: string;
    gsModule: string;
    updatedAt: string;
  } | undefined {
    const row = this.db
      .prepare(
        `SELECT total_award_amount AS totalAwardAmount, total_obligated AS totalObligated, total_drawn_down AS totalDrawnDown,
                available_balance AS availableBalance, current_budget_start AS currentBudgetStart, current_budget_end AS currentBudgetEnd,
                gs_module AS gsModule, updated_at AS updatedAt
           FROM grant_record WHERE id = ?`
      )
      .get(grantId) as unknown as {
        totalAwardAmount: number | null; totalObligated: number | null; totalDrawnDown: number | null; availableBalance: number | null;
        currentBudgetStart: string; currentBudgetEnd: string; gsModule: string; updatedAt: string;
      } | undefined;
    if (row === undefined) return undefined;
    const amount = (v: number | null): number | null => (v === null || v === undefined ? null : Number(v));
    return {
      totalAwardAmount: amount(row.totalAwardAmount),
      totalObligated: amount(row.totalObligated),
      totalDrawnDown: amount(row.totalDrawnDown),
      availableBalance: amount(row.availableBalance),
      currentBudgetStart: String(row.currentBudgetStart ?? ''),
      currentBudgetEnd: String(row.currentBudgetEnd ?? ''),
      gsModule: String(row.gsModule ?? ''),
      updatedAt: String(row.updatedAt ?? ''),
    };
  }

  // AB#ST-027, criterion 1 (FR-REC-05): writes the UEI events for a change of the stored UEI data of a grant:
  // UEI Data Pulled (the UEI or its expiration date changed), UEI Expiration Changed (the expiration date changed) and
  // UEI Expired (the expiration date is now before today and was not before). Nothing is written when nothing changed.
  private recordUeiChanges(
    grantId: number,
    before: { uei: string; exp: string },
    after: { uei: string; exp: string },
    today: string
  ): void {
    const recordId = grantRecordId(grantId);
    if (after.uei === before.uei && after.exp === before.exp) return;
    this.recordEvent({ recordType: 'grant', recordId, eventTypeId: EVENT_TYPE_UEI_DATA_PULLED, eventType: 'UEI Data Pulled',
      field: 'UEI', oldValue: before.uei, newValue: after.uei });
    if (after.exp !== before.exp) {
      this.recordEvent({ recordType: 'grant', recordId, eventTypeId: EVENT_TYPE_UEI_EXPIRATION_CHANGED, eventType: 'UEI Expiration Changed',
        field: 'UEI Expiration Date', oldValue: before.exp, newValue: after.exp });
    }
    const expiredNow = after.exp !== '' && after.exp < today;
    const expiredBefore = before.exp !== '' && before.exp < today;
    if (expiredNow && !expiredBefore) {
      this.recordEvent({ recordType: 'grant', recordId, eventTypeId: EVENT_TYPE_UEI_EXPIRED, eventType: 'UEI Expired',
        field: 'UEI Expiration Date', oldValue: before.exp, newValue: after.exp });
    }
  }

  // Records (or updates) the active alert of the grant with the document number it is on.
  // AB#ST-004, BR-MET-05: the day the alert became active is recorded (active_since). A new alert starts today; an alert
  // that is already active keeps its start day; an inactive alert that is set active again starts again today.
  setAlertDocument(grantId: number, alertType: string, documentNumber: string): void {
    const today = new Date().toISOString().slice(0, 10);
    const row = this.db.prepare('SELECT id FROM grant_alert WHERE grant_id = ? AND alert_type = ? ORDER BY id LIMIT 1').get(grantId, alertType) as unknown as { id: number } | undefined;
    if (row) {
      // SQLite reads the active and active_since values as they were before this update.
      this.db
        .prepare(
          "UPDATE grant_alert SET document_number = ?, active = 1, active_since = CASE WHEN active = 1 AND active_since <> '' THEN active_since ELSE ? END WHERE id = ?"
        )
        .run(documentNumber.trim(), today, row.id);
    } else {
      this.db
        .prepare('INSERT INTO grant_alert (grant_id, alert_type, document_number, active_since) VALUES (?, ?, ?, ?)')
        .run(grantId, alertType, documentNumber.trim(), today);
    }
  }

  addDocumentBudget(grantId: number, documentNumber: string, budgetStart: string, budgetEnd: string): void {
    this.db
      .prepare('INSERT INTO grant_document_budget (grant_id, document_number, budget_start, budget_end) VALUES (?, ?, ?, ?)')
      .run(grantId, documentNumber.trim(), budgetStart.trim(), budgetEnd.trim());
  }

  // AB#PAM-11, criterion 1 (FR-RPT-04): the received date, review status, reviewer, days in review and compliance status are optional.
  addFfrReport(grantId: number, r: {
    documentNumber: string; reportingPeriod: string; reportingFrequency: string; dueDate: string; submitted?: boolean;
    submitDate?: string; agencyReviewDate?: string; status?: string;
    receivedDate?: string; reviewStatus?: string; reviewer?: string; daysInReview?: number | null; complianceStatus?: string;
  }): void {
    this.db
      .prepare(`INSERT INTO grant_ffr_report (grant_id, document_number, reporting_period, reporting_frequency, due_date, submitted, submit_date,
                  agency_review_date, status, received_date, review_status, reviewer, days_in_review, compliance_status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(grantId, r.documentNumber.trim(), r.reportingPeriod.trim(), r.reportingFrequency.trim(), r.dueDate.trim(), r.submitted ? 1 : 0,
        (r.submitDate ?? '').trim(), (r.agencyReviewDate ?? '').trim(), (r.status ?? '').trim(),
        (r.receivedDate ?? '').trim(), (r.reviewStatus ?? '').trim(), (r.reviewer ?? '').trim(),
        r.daysInReview === undefined || r.daysInReview === null ? null : Math.trunc(r.daysInReview), (r.complianceStatus ?? '').trim());
  }

  // AB#ST-018, criteria 1-2 (FR-GDP-07): the SF-425 reports of a grant for the Grant Information grid. Open reports are the ones
  // not yet submitted; includeAll (the "All" toggle) adds the past (submitted) reports. Each report carries the active alerts
  // recorded on its document number. Parameterized; the grant id is a bound value.
  listFfrReports(grantId: number, includeAll = false): FfrReportView[] {
    const rows = this.db
      .prepare(
        `SELECT document_number AS documentNumber, reporting_period AS reportingPeriod, reporting_frequency AS frequency,
                due_date AS dueDate, submitted, submit_date AS submitDate, agency_review_date AS agencyReviewDate, status,
                received_date AS receivedDate, review_status AS reviewStatus, reviewer, days_in_review AS daysInReview,
                compliance_status AS complianceStatus
         FROM grant_ffr_report WHERE grant_id = ? AND (? = 1 OR submitted = 0) ORDER BY due_date, id`
      )
      .all(grantId, includeAll ? 1 : 0) as unknown as {
        documentNumber: string; reportingPeriod: string; frequency: string; dueDate: string; submitted: number;
        submitDate: string; agencyReviewDate: string; status: string; receivedDate: string; reviewStatus: string;
        reviewer: string; daysInReview: number | null; complianceStatus: string;
      }[];
    // AB#FIX-02, criterion 1: the document alerts of the grant, read from GMPA_ALERT (see activeAlertRows).
    const alertRows = this.activeAlertRows([grantId]).filter((a) => a.documentNumber !== '');
    return rows.map((r) => ({
      documentNumber: String(r.documentNumber ?? ''),
      reportingPeriod: String(r.reportingPeriod ?? ''),
      frequency: String(r.frequency ?? ''),
      dueDate: String(r.dueDate ?? ''),
      submitted: Number(r.submitted) === 1,
      submitDate: String(r.submitDate ?? ''),
      agencyReviewDate: String(r.agencyReviewDate ?? ''),
      status: String(r.status ?? ''),
      receivedDate: String(r.receivedDate ?? ''),
      reviewStatus: String(r.reviewStatus ?? ''),
      reviewer: String(r.reviewer ?? ''),
      daysInReview: r.daysInReview === null || r.daysInReview === undefined ? null : Number(r.daysInReview),
      complianceStatus: String(r.complianceStatus ?? ''),
      alerts: [...new Set(alertRows.filter((a) => a.documentNumber === r.documentNumber).map((a) => a.alert))],
    }));
  }

  // ST-009 AC5: active templates whose alert type matches an active alert on the grant.
  // ST-027 / BR-EML-02: only active templates, offered by the record's active alerts (Custom Email is
  // always offered by the form). A template with a known name is matched by the alerts listed for it;
  // other templates fall back to their stored alert type.
  listEmailTemplates(grantId: number): EmailTemplate[] {
    // AB#FIX-02, criterion 1: the grant's active alert names, read from GMPA_ALERT (see activeAlertRows).
    const alerts = [...new Set(this.activeAlertRows([grantId]).map((a) => a.alert.trim().toLowerCase()))];
    const rows = this.db
      .prepare(
        `SELECT t.id AS id, t.name AS name, t.subject AS subject, t.body AS body, t.alert_type AS alertType
         FROM gmpa_email_template t WHERE t.active = 1 ORDER BY t.name, t.id`
      )
      .all() as unknown as (EmailTemplate & { alertType: string })[];
    // AB#FIX-03, criterion 2 (TPL-01 to TPL-05): the alert names are the GMPA_ALERT_TYPE names of alertCatalogue.ts (for example
    // "Full Draw 120 Days", "No Draw 90 Days", "SF-425 Delinquent 14+ Days"), so each template is offered by the alerts it applies to.
    const rules: Record<string, (a: string) => boolean> = {
      'uei 30 day reminder': (a) => a === 'uei exp 30 days',
      'uei 60 day reminder': (a) => a === 'uei exp 60 days',
      'uei expired reminder': (a) => a === 'uei expired',
      // ST-030 / TPL-01: offered by the 120, 60 and 30 day UEI expiration alerts.
      'uei 120 / 60 / 30 day reminder': (a) => a === 'uei exp 120 days' || a === 'uei exp 60 days' || a === 'uei exp 30 days',
      // ST-032 / TPL-03: offered by the SF-425 delinquent alerts (14+ days included).
      'sf-425 submission overdue': (a) => a === 'sf-425 delinquent' || a === 'sf-425 delinquent 14+ days',
      // ST-033 / TPL-04: offered by the no drawdown alerts (No Draw 90 / 120 / 180+ Days, and the "No Drawdown" names the nightly
      // refresh stores). AB#P-06, criterion 9: any active No Drawdown alert of the grant offers the template.
      'no drawdown': (a) => a.startsWith('no draw'),
      // ST-034 / TPL-05: offered by the full drawdown alert (catalogue name, or the name the nightly refresh stores).
      'full drawdown': (a) => a === 'full draw 120 days' || a === 'full drawdown 120 days',
    };
    return rows
      .filter((t) => {
        // ST-027 criterion 4: Custom Email (ID 9) is always offered, whatever the alerts.
        if (t.id === CUSTOM_EMAIL_TEMPLATE_ID) return true;
        const rule = rules[t.name.trim().toLowerCase()];
        return rule ? alerts.some(rule) : alerts.includes(t.alertType.trim().toLowerCase());
      })
      .map(({ id, name, subject, body }) => ({ id, name, subject, body }));
  }

  listContactHistory(email: string): { name: string; event: string; createdAt: string }[] {
    return this.db
      .prepare('SELECT name, event, created_at AS createdAt FROM contact_history WHERE email = ? ORDER BY id')
      .all(email) as unknown as { name: string; event: string; createdAt: string }[];
  }

  // ST-007 AC1: type-ahead search of existing contacts by name or email.
  searchContacts(q: string): ExistingContact[] {
    // '!' is the single-character LIKE escape.
    const term = q.trim().toLowerCase().replace(/[!%_]/g, (m) => `!${m}`);
    if (term === '') return [];
    const like = `%${term}%`;
    const fromAssignments = this.db
      .prepare(
        `SELECT name, email, MAX(phone) AS phone, MIN(source) AS source
         FROM grant_assignment
         WHERE LOWER(name) LIKE ? ESCAPE '!' OR LOWER(email) LIKE ? ESCAPE '!'
         GROUP BY name, email`
      )
      .all(like, like) as unknown as ExistingContact[];
    const fromContacts = this.db
      .prepare(
        `SELECT name, email, '' AS phone, 'PAM' AS source FROM contact
         WHERE LOWER(name) LIKE ? ESCAPE '!' OR LOWER(email) LIKE ? ESCAPE '!'`
      )
      .all(like, like) as unknown as ExistingContact[];
    const merged = new Map<string, ExistingContact>();
    for (const c of [...fromAssignments, ...fromContacts]) {
      const k = `${c.name}|${c.email}`;
      const prev = merged.get(k);
      if (!prev) merged.set(k, { ...c });
      else {
        if (prev.phone === '') prev.phone = c.phone;
      }
    }
    // Only a row in the contact table reliably proves the contact was created in PAM;
    // legacy assignments default to source 'PAM' and are not trusted.
    for (const c of merged.values()) {
      c.source = this.hasPamContactRow(c.name, c.email) ? 'PAM' : c.source === 'PAM' ? 'Unknown' : c.source;
    }
    return [...merged.values()]
      .sort((a, b) => a.name.localeCompare(b.name) || a.email.localeCompare(b.email))
      .slice(0, 10);
  }

  private hasPamContactRow(name: string, email: string): boolean {
    return !!this.db.prepare('SELECT 1 AS x FROM contact WHERE name = ? AND email = ?').get(name, email);
  }

  // Resolves an organization typed as recipient name or UEI to the recipient name.
  resolveRecipient(org: string): string | undefined {
    const v = org.trim();
    if (v === '') return undefined;
    const row = this.db
      .prepare('SELECT recipient FROM grant_record WHERE recipient = ? OR (uei <> \'\' AND uei = ?) ORDER BY id LIMIT 1')
      .get(v, v) as unknown as { recipient: string } | undefined;
    return row?.recipient;
  }

  // Not-closed grants; limited to one recipient when given.
  listGrantChoices(recipient?: string): { id: number; fain: string; recipient: string }[] {
    return this.listGrants()
      .filter((g) => recipient === undefined || g.recipient === recipient)
      .map((g) => ({ id: g.id, fain: g.fain, recipient: g.recipient }));
  }

  // ST-007 AC6/AC7: saves a new PAM contact on each selected grant and writes a history event per grant.
  // The actor (signed-in user name) is recorded on each history row; empty for automation ("System").
  addRecipientContact(input: RecipientContactInput, grantIds: number[], actor: string = ''): { ok: true } | { ok: false; errors: Record<string, string> } {
    const errors = validateRecipientContact(input);
    const recipient = this.resolveRecipient(input.organization);
    if (!errors.organization && recipient === undefined) errors.organization = 'Enter a recipient name or UEI that exists.';
    if (Object.keys(errors).length > 0) return { ok: false, errors };
    const allowed = new Set(this.listGrantChoices(recipient).map((g) => g.id));
    const ids = [...new Set(grantIds)];
    if (ids.length === 0 || !ids.every((id) => allowed.has(id))) {
      return { ok: false, errors: { grants: 'Choose at least one grant of the organization.' } };
    }
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      const ins = this.db.prepare(
        `INSERT INTO grant_assignment (grant_id, role, name, phone, email, source, updated_at, job_title, department, comment, portal_access)
         VALUES (?, ?, ?, ?, ?, 'PAM', ?, ?, ?, ?, ?)`
      );
      // AC6: also keep the contact in the contact table so the Contacts page lists it.
      if (!this.hasPamContactRow(input.name.trim(), input.email.trim())) {
        this.db
          .prepare('INSERT INTO contact (name, email, organization, first_name, last_name) VALUES (?, ?, ?, ?, ?)')
          .run(input.name.trim(), input.email.trim(), recipient ?? input.organization.trim(),
            splitName(input.name).firstName, splitName(input.name).lastName);
      }
      // Roles are optional; a contact without roles is stored with an empty role.
      // ST-025 criterion 2: all roles of the contact on one grant go into one comma-separated value.
      const roleValue = joinRoles([...new Set(input.roles)]);
      for (const id of ids) {
        ins.run(id, roleValue, input.name.trim(), formatPhone(input.phone) ?? input.phone.trim(), input.email.trim(), now, input.jobTitle.trim(),
          input.department.trim(), input.comment.trim(), input.portalAccess ? 1 : 0);
        // AB#ST-009, criterion 1: the added contact is a history event on the grant, with its user and the new values
        // (name, organization, roles, email, phone, job title, department, portal access, comment).
        const added = [
          `Name: ${input.name.trim()}`,
          `Organization: ${recipient ?? input.organization.trim()}`,
          `Roles: ${roleValue}`,
          `Email: ${input.email.trim()}`,
          `Phone: ${formatPhone(input.phone) ?? input.phone.trim()}`,
          `Job Title: ${input.jobTitle.trim()}`,
          `Department: ${input.department.trim()}`,
          `Portal access: ${input.portalAccess ? 'Yes' : 'No'}`,
          `Comment: ${input.comment.trim()}`,
        ].join('; ');
        this.writeGrantHistory(id, `Contact added (Source = PAM): ${input.name.trim()}`, now, actor, 'Contact', '', added);
      }
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return { ok: true };
  }

  // ST-007 AC1/AC2: associates an existing contact; only contacts created in PAM are allowed.
  associateExistingContact(name: string, email: string, grantIds: number[], actor: string = ''): 'ok' | 'notPam' | 'invalid' {
    // Only the contact table proves PAM creation (legacy assignments default to source 'PAM').
    if (!this.hasPamContactRow(name, email)) return 'notPam';
    const rows = this.db
      .prepare("SELECT role, phone, job_title AS jobTitle, department, comment, portal_access AS portal FROM grant_assignment WHERE name = ? AND email = ? AND source = 'PAM'")
      .all(name, email) as unknown as { role: string; phone: string; jobTitle: string; department: string; comment: string; portal: number }[];
    if (rows.length === 0) {
      rows.push({ role: '', phone: '', jobTitle: '', department: '', comment: '', portal: 0 });
    }
    const allowed = new Set(this.listGrantChoices().map((g) => g.id));
    const ids = [...new Set(grantIds)];
    if (ids.length === 0 || !ids.every((id) => allowed.has(id))) return 'invalid';
    const template = rows[0];
    const roleList = [...new Set(rows.flatMap((r) => parseRoles(r.role)))];
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      const has = this.db.prepare('SELECT id, role FROM grant_assignment WHERE grant_id = ? AND name = ? AND email = ? ORDER BY id');
      const upd = this.db.prepare('UPDATE grant_assignment SET role = ?, updated_at = ? WHERE id = ?');
      const del = this.db.prepare('DELETE FROM grant_assignment WHERE id = ?');
      const ins = this.db.prepare(
        `INSERT INTO grant_assignment (grant_id, role, name, phone, email, source, updated_at, job_title, department, comment, portal_access)
         VALUES (?, ?, ?, ?, ?, 'PAM', ?, ?, ?, ?, ?)`
      );
      for (const id of ids) {
        const existing = has.all(id, name, email) as unknown as { id: number; role: string }[];
        // AB#ST-009, criterion 1: the old and new roles of the contact on this grant (empty old value when none existed).
        let before = '';
        let after: string;
        if (existing.length === 0) {
          after = joinRoles(roleList);
          ins.run(id, after, name, template.phone, email, now, template.jobTitle, template.department, template.comment, template.portal);
        } else {
          // ST-025 criterion 2: merge into the existing comma-separated roles of the contact on this grant.
          before = joinRoles([...new Set(existing.flatMap((x) => parseRoles(x.role)))]);
          after = joinRoles([...new Set([...existing.flatMap((x) => parseRoles(x.role)), ...roleList])]);
          if (after !== existing[0].role) upd.run(after, now, existing[0].id);
          for (const extra of existing.slice(1)) del.run(extra.id);
        }
        // AB#ST-009, criterion 1: the associated contact is a history event on the grant, with its user and the old and new values.
        this.writeGrantHistory(id, `Contact associated (Source = PAM): ${name}`, now, actor, 'Contact',
          `${name}; Roles: ${before}`, `${name}; Roles: ${after}`);
      }
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return 'ok';
  }

  // ST-008: current editable values of a contact; pamCreated is proven only by the contact table.
  getEditableContact(name: string, email: string): EditableContact | undefined {
    const row = this.db
      .prepare(
        `SELECT phone, job_title AS jobTitle, department, comment, portal_access AS portal
         FROM grant_assignment WHERE name = ? AND email = ? ORDER BY id LIMIT 1`
      )
      .get(name, email) as unknown as
      | { phone: string; jobTitle: string; department: string; comment: string; portal: number }
      | undefined;
    const pam = this.hasPamContactRow(name, email);
    if (!row && !pam) return undefined;
    const roleRows = [...new Set(
      (this.db
        .prepare("SELECT DISTINCT role FROM grant_assignment WHERE name = ? AND email = ? AND role <> ''")
        .all(name, email) as unknown as { role: string }[]).flatMap((r) => parseRoles(r.role))
    )].sort().map((role) => ({ role }));
    // Stored organization for PAM contacts; otherwise (or for legacy rows) the recipient of the first grant.
    const stored = this.db
      .prepare('SELECT organization FROM contact WHERE name = ? AND email = ? ORDER BY id LIMIT 1')
      .get(name, email) as unknown as { organization: string } | undefined;
    const fromGrant = this.db
      .prepare(
        `SELECT g.recipient AS recipient FROM grant_assignment a JOIN grant_record g ON g.id = a.grant_id
         WHERE a.name = ? AND a.email = ? ORDER BY a.id LIMIT 1`
      )
      .get(name, email) as unknown as { recipient: string } | undefined;
    return {
      pamCreated: pam,
      organization: stored?.organization || fromGrant?.recipient || '',
      roles: roleRows.map((r) => r.role),
      name,
      email,
      phone: row?.phone ?? '',
      jobTitle: row?.jobTitle ?? '',
      department: row?.department ?? '',
      comment: row?.comment ?? '',
      portalAccess: (row?.portal ?? 0) === 1,
    };
  }

  // ST-008 AC1/AC2/AC3: PAM-created contacts edit every field except email; other sources edit Comment only.
  // Each change writes a history event with old and new values on every affected grant.
  // AB#ST-009, criterion 1: the actor (signed-in user name) is recorded with the history rows; empty means "System".
  updateRecipientContact(
    name: string,
    email: string,
    input: EditContactInput,
    actor: string = ''
  ): { ok: true } | { ok: false; notFound?: true; errors: Record<string, string> } {
    const current = this.getEditableContact(name, email);
    if (!current) return { ok: false, notFound: true, errors: {} };
    const allowedRoles = RECIPIENT_CONTACT_ROLES as readonly string[];
    const next: EditContactInput = current.pamCreated
      ? input
      : { ...input, name: current.name, phone: current.phone, jobTitle: current.jobTitle, department: current.department, portalAccess: current.portalAccess, roles: undefined };
    const errors = validateRecipientContact({
      name: next.name, organization: '-', jobTitle: next.jobTitle, department: next.department,
      email, phone: next.phone, roles: next.roles ?? [], portalAccess: next.portalAccess, comment: next.comment,
    });
    delete errors.organization;
    // Email is read-only on edit (ST-037 AC6); fields of other-source contacts are not editable, so not validated.
    delete errors.email;
    if (!current.pamCreated) {
      delete errors.name;
      delete errors.phone;
    }
    // Organization is editable for PAM contacts only; a changed value must name an existing recipient or UEI.
    let newOrg = current.organization;
    if (current.pamCreated && input.organization !== undefined && input.organization.trim() !== current.organization) {
      const typed = input.organization.trim();
      if (typed === '') errors.organization = 'A value is required';
      else if (typed.length > 200) errors.organization = 'Enter an organization of up to 200 characters.';
      else {
        const resolved = this.resolveRecipient(typed);
        if (resolved === undefined) errors.organization = 'Enter a recipient name or UEI that exists.';
        else newOrg = resolved;
      }
    }
    if (Object.keys(errors).length > 0) return { ok: false, errors };
    // Roles outside the editable set are preserved as they are.
    const keptRoles = current.roles.filter((r) => !allowedRoles.includes(r));
    const newRoles = next.roles === undefined ? current.roles : [...new Set([...next.roles, ...keptRoles])].sort();
    const clean: EditContactInput = {
      name: next.name.trim(), phone: formatPhone(next.phone) ?? next.phone.trim(), jobTitle: next.jobTitle.trim(),
      department: next.department.trim(), portalAccess: next.portalAccess, comment: next.comment.trim(),
    };
    const rolesChanged = newRoles.join(',') !== current.roles.join(',');
    const labels: [string, string, string][] = [
      ['Name', current.name, clean.name],
      ['Organization', current.organization, newOrg],
      ['Phone', current.phone, clean.phone],
      ['Job Title', current.jobTitle, clean.jobTitle],
      ['Department', current.department, clean.department],
      ['Recipient Portal access', current.portalAccess ? 'Yes' : 'No', clean.portalAccess ? 'Yes' : 'No'],
      ['Roles', current.roles.join(', '), newRoles.join(', ')],
      ['Comment', current.comment, clean.comment],
    ];
    const changes = labels.filter(([, o, n]) => o !== n);
    if (changes.length === 0) return { ok: true };
    const now = new Date().toISOString();
    const text = `Contact edited: ${changes.map(([l, o, n]) => `${l} "${o}" -> "${n}"`).join('; ')}`;
    this.db.exec('BEGIN');
    try {
      const grants = this.db
        .prepare('SELECT DISTINCT grant_id AS g FROM grant_assignment WHERE name = ? AND email = ?')
        .all(name, email) as unknown as { g: number }[];
      if (current.pamCreated) {
        this.db
          .prepare(
            `UPDATE grant_assignment SET name = ?, phone = ?, job_title = ?, department = ?, portal_access = ?, comment = ?, updated_at = ?
             WHERE name = ? AND email = ? AND source = 'PAM'`
          )
          .run(clean.name, clean.phone, clean.jobTitle, clean.department, clean.portalAccess ? 1 : 0, clean.comment, now, name, email);
        this.db
          .prepare('UPDATE contact SET name = ?, organization = ?, first_name = ?, last_name = ? WHERE name = ? AND email = ?')
          .run(clean.name, newOrg, splitName(clean.name).firstName, splitName(clean.name).lastName, name, email);
        if (rolesChanged) this.applyRoles(grants.map((x) => x.g), clean.name, email, newRoles, now);
      } else {
        this.db
          .prepare('UPDATE grant_assignment SET comment = ?, updated_at = ? WHERE name = ? AND email = ?')
          .run(clean.comment, now, name, email);
      }
      // AB#ST-009, criterion 1: each history row keeps the user, the changed fields, and their old and new values.
      const field = changes.map(([l]) => l).join(', ');
      const oldText = changes.map(([l, o]) => `${l}: ${o}`).join('; ');
      const newText = changes.map(([l, , n]) => `${l}: ${n}`).join('; ');
      for (const { g } of grants) this.writeGrantHistory(g, text, now, actor, field, oldText, newText);
      // AC3: always recorded, also for a contact without any grant.
      this.db
        .prepare('INSERT INTO contact_history (name, email, event, created_at, user_name, field, old_value, new_value) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(clean.name, email, text, now, actor.trim() || 'System', field, oldText, newText);
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return { ok: true };
  }

  // ST-008 AC1: makes each grant's PAM assignments of the contact match the chosen roles.
  private applyRoles(grantIds: number[], name: string, email: string, roles: string[], now: string): void {
    const sel = this.db.prepare("SELECT id, role FROM grant_assignment WHERE grant_id = ? AND name = ? AND email = ? AND source = 'PAM' ORDER BY id");
    const del = this.db.prepare('DELETE FROM grant_assignment WHERE id = ?');
    const upd = this.db.prepare('UPDATE grant_assignment SET role = ?, updated_at = ? WHERE id = ?');
    for (const g of grantIds) {
      const rows = sel.all(g, name, email) as unknown as { id: number; role: string }[];
      if (rows.length === 0) continue;
      // ST-025 criterion 2: one row per grant holding the comma-separated roles.
      upd.run(joinRoles(roles), now, rows[0].id);
      for (const r of rows.slice(1)) del.run(r.id);
    }
  }

  // ST-017 AC2: History tab of a grant = legacy history rows plus event-log events, minus excluded event types.
  listGrantHistory(grantId: number): { event: string; createdAt: string }[] {
    // Legacy rows written before the event log for note events (types 1-3, excluded by AC2) stay hidden.
    const legacyNote = /^(PAM Note Added|Note Added|Note Edited|Note Deleted|Add Note|Edit Note|Delete Note)\b/i;
    const legacy = (this.db
      .prepare('SELECT event, created_at AS createdAt FROM grant_history WHERE grant_id = ? ORDER BY id')
      .all(grantId) as unknown as { event: string; createdAt: string }[])
      .filter((r) => !legacyNote.test(r.event.trim()));
    const events = [...this.listEvents('grant', String(grantId)), ...this.listEvents('grant', grantRecordId(grantId))].map((e) => ({ event: e.eventType, createdAt: e.createdAt }));
    return [...legacy, ...events].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  }

  // ST-017 AC2: History tab of a recipient (keyed by recipient name), minus excluded event types.
  listRecipientHistory(recipient: string): { event: string; createdAt: string }[] {
    return this.listEvents('recipient', recipient).map((e) => ({ event: e.eventType, createdAt: e.createdAt }));
  }

  // AB#ST-027, criteria 1-2 (FR-REC-05): the Recipient History event log, newest first. It holds the recipient's Sent Email
  // events and its UEI events (UEI data pulled into PAM, UEI expiration changes, UEI expired), recorded on the recipient and
  // on its grants. Grant Sent Email events are left out, since each one has a recipient event already. Excluded event types
  // are left out as in the recipient and grant histories. Parameterized; the recipient name and grant keys are bound values.
  // AB#PAM-10, criterion 5 (FR-REC-05): with a UEI, only the grants of that recipient name and UEI are read, and no recipient-record
  // event is kept (those are kept per name only).
  listRecipientActivity(recipient: string, uei?: string): GrantActivityEntry[] {
    const isUei = (eventType: string) => /\bUEI\b/i.test(eventType.trim());
    const scope = this.recipientGrantScope(recipient, uei);
    const grantIds = (this.db
      .prepare(scope.sql)
      .all(...scope.params) as unknown as { id: number }[]).map((g) => Number(g.id));
    const grantKeys = grantIds.flatMap((id) => [grantRecordId(id), String(id)]);
    const columns = `SELECT id, record_type AS recordType, record_id AS recordId, event_type_id AS eventTypeId, event_type AS eventType,
                user_name AS user, field, old_value AS oldValue, new_value AS newValue, comment, created_at AS createdAt,
                email_id AS emailId FROM event_log WHERE`;
    type Row = GrantActivityEntry & { id: number };
    const recipientRows: Row[] = uei !== undefined ? [] : (this.db
      .prepare(`${columns} record_type = 'recipient' AND record_id = ?`)
      .all(recipient) as unknown as Row[]);
    const grantRows = grantKeys.length === 0
      ? []
      : (this.db
          .prepare(`${columns} record_type = 'grant' AND record_id IN (${grantKeys.map(() => '?').join(', ')})`)
          .all(...grantKeys) as unknown as Row[]);
    const fromRecipient = recipientRows.filter((e) =>
      !EXCLUDED_RECIPIENT_EVENTS.includes(Number(e.eventTypeId)) &&
      (Number(e.eventTypeId) === EVENT_TYPE_SENT_EMAIL || isUei(e.eventType)));
    const fromGrants = grantRows.filter((e) => !EXCLUDED_GRANT_EVENTS.includes(Number(e.eventTypeId)) && isUei(e.eventType));
    return [...fromRecipient, ...fromGrants]
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : Number(b.id) - Number(a.id)))
      .map((e) => ({ ...e, emailId: Number(e.emailId ?? 0) }));
  }

  // ST-004 AC1-AC3: By Contact rows (toggle + filters) and right-rail statistics.
  listContacts(
    filters: ContactFilters = {},
    scope: 'active' | 'all' = 'active',
    today: string = new Date().toISOString().slice(0, 10)
  ): ByContactResult {
    const raw = this.db
      .prepare(
        `SELECT a.name AS name, a.phone AS phone, a.email AS email, a.role AS jobTitle, a.source AS source,
                a.end_date AS endDate, a.start_date AS startDate, g.recipient AS recipient, g.program_office AS programOffice,
                g.portfolio AS portfolio, g.region AS region, g.grant_program AS grantProgram, g.status AS grantStatus
         FROM grant_assignment a JOIN grant_record g ON g.id = a.grant_id
         ORDER BY a.name, a.id`
      )
      .all() as unknown as (Omit<ContactRow, 'contactType' | 'organization' | 'status' | 'statusColor'> & { endDate: string; startDate: string; grantStatus: string })[];
    const has = (v: string, f?: string) => !f || v.toLowerCase().includes(f.trim().toLowerCase());
    const seen = new Set<string>();
    const rows: ContactRow[] = [];
    for (const r of expandRoles(raw.map((x) => ({ ...x, role: x.jobTitle })))) {
      r.jobTitle = r.role;
      // Active: started (no start date or not after today) and not ended.
      if (scope === 'active' && ((r.endDate !== '' && r.endDate < today) || (r.startDate !== '' && r.startDate > today))) {
        continue;
      }
      const contactType: ContactType = RECIPIENT_ROLES.includes(r.jobTitle) ? 'Recipient' : 'Grantor';
      const organization = contactType === 'Recipient' ? r.recipient : r.programOffice;
      const status = assignmentStatus(r, r.grantStatus, today);
      // ST-024: assignments with different statuses stay separate rows so each keeps its own status.
      const key = [r.email === '' ? r.name : r.email, r.jobTitle, organization, r.source, status].join('|');
      if (seen.has(key)) continue;
      if (
        !(
          has(r.portfolio, filters.portfolio) &&
          has(r.region, filters.region) &&
          has(r.grantProgram, filters.grantProgram) &&
          has(r.programOffice, filters.programOffice) &&
          (!filters.contactType || filters.contactType === contactType) &&
          has(r.recipient, filters.recipient) &&
          has(organization, filters.organization) &&
          has(r.source, filters.source)
        )
      ) {
        continue;
      }
      seen.add(key);
      rows.push({
        status,
        statusColor: ASSIGNMENT_STATUS_COLORS[status],
        name: r.name,
        phone: r.phone,
        email: r.email,
        jobTitle: r.jobTitle,
        contactType,
        organization,
        source: r.source,
        portfolio: r.portfolio,
        region: r.region,
        grantProgram: r.grantProgram,
        programOffice: r.programOffice,
        recipient: r.recipient,
      });
    }
    const grantorContacts = rows.filter((c) => c.contactType === 'Grantor').length;
    const recipientRows = rows.filter((c) => c.contactType === 'Recipient');
    const recipients = new Set(recipientRows.map((c) => c.organization));
    const bySource = new Map<string, number>();
    for (const c of rows) bySource.set(c.source, (bySource.get(c.source) ?? 0) + 1);
    return {
      rows,
      stats: {
        totalGrantorContacts: grantorContacts,
        totalRecipientContacts: recipientRows.length,
        averageContactsPerRecipient:
          recipients.size === 0 ? 0 : Math.round((recipientRows.length / recipients.size) * 100) / 100,
      },
      sourceBreakdown: [...bySource.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([source, count]) => ({ source, count })),
    };
  }

  // ST-005 AC1-AC3: detail for one recipient contact, identified by name and email.
  getContactDetail(
    name: string,
    email: string,
    scope: 'active' | 'all' = 'active',
    today: string = new Date().toISOString().slice(0, 10),
    contactType: ContactType = 'Recipient'
  ): ContactDetail | undefined {
    const raw = this.db
      .prepare(
        `SELECT a.role AS role, a.phone AS phone, a.source AS source, a.start_date AS startDate, a.end_date AS endDate,
                a.updated_at AS updatedAt, g.fain AS fain, g.status AS pmsStatus, g.recipient AS recipient, g.program_office AS programOffice
         FROM grant_assignment a JOIN grant_record g ON g.id = a.grant_id
         WHERE a.name = ? AND a.email = ?
         ORDER BY g.fain, a.id`
      )
      .all(name, email) as unknown as {
      role: string;
      phone: string;
      source: string;
      startDate: string;
      endDate: string;
      fain: string;
      pmsStatus: string;
      recipient: string;
      programOffice: string;
      updatedAt?: string;
    }[];
    const recipientRows = expandRoles(raw)
      // ST-006 AC1: grantor detail uses the non-recipient roles.
      .filter((r) => RECIPIENT_ROLES.includes(r.role) === (contactType === 'Recipient'))
      .sort((x, y) => (x.fain < y.fain ? -1 : x.fain > y.fain ? 1 : 0));
    if (recipientRows.length === 0) return undefined;
    const first = recipientRows[0];
    const uniq = (v: string[]) => [...new Set(v.filter((x) => x !== ''))].sort((x, y) => x.localeCompare(y));
    const period = (r: { startDate: string; endDate: string }) =>
      r.startDate === '' && r.endDate === '' ? '' : `${r.startDate} - ${r.endDate}`;
    const assignments = recipientRows
      .filter((r) => scope === 'all' || !((r.endDate !== '' && r.endDate < today) || (r.startDate !== '' && r.startDate > today)))
      .map((r) => {
        const status = assignmentStatus(r, r.pmsStatus, today);
        return {
          role: r.role,
          fain: r.fain,
          projectPeriod: period(r),
          pmsStatus: r.pmsStatus,
          startDate: r.startDate,
          endDate: r.endDate,
          status,
          statusColor: ASSIGNMENT_STATUS_COLORS[status],
          source: r.source,
        };
      });
    return {
      name,
      email,
      phone: first.phone,
      jobTitle: uniq(recipientRows.map((r) => r.role)).join(', '),
      recipients: uniq(recipientRows.map((r) => r.recipient)),
      departments: uniq(recipientRows.map((r) => r.programOffice)),
      sources: uniq(recipientRows.map((r) => r.source)),
      // Latest recorded update across the contact's assignments; empty when none is recorded.
      lastUpdated: recipientRows.map((r) => r.updatedAt ?? '').reduce((m, v) => (v > m ? v : m), ''),
      assignments,
      grantAssociations: recipientRows.map((r) => ({
        fain: r.fain,
        role: r.role,
        projectPeriod: period(r),
        pmsStatus: r.pmsStatus,
      })),
    };
  }

  // ST-003 AC2: only recipients with at least one grant that is not CLOSED.
  listRecipients(filters: RecipientFilters = {}): RecipientRow[] {
    const grants = this.listGrants({
      portfolio: filters.portfolio,
      region: filters.region,
      grantProgram: filters.grantProgram,
      programOffice: filters.programOffice,
      // AB#ST-012, FR-GRID-02: the Recipients State/Territory and Business Type filters.
      recipientState: filters.recipientState,
      businessType: filters.businessType,
    });
    const byName = new Map<string, GrantRow[]>();
    for (const g of grants) {
      if (!filterMatches(g.recipient, filters.recipient)) continue;
      const list = byName.get(g.recipient) ?? [];
      list.push(g);
      byName.set(g.recipient, list);
    }
    return [...byName.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, gs]) => {
        const people = { GMS: [], GMO: [], PO: [], PAO: [], AO: [], 'PI/PD': [] } as Record<GrantRole, string[]>;
        for (const r of GRANT_ROLES) {
          // ST-003 AC3: unique names, alphabetical.
          people[r] = [...new Set(gs.flatMap((g) => g.people[r]))].sort((x, y) => x.localeCompare(y));
        }
        return { name, activeGrants: gs.length, people, grants: gs };
      });
  }

  // AB#ST-024, FR-REC-02 / BR-GEN-11: every grant (CLOSED ones included) with the fields of the Recipients grid. Read-only;
  // the queries have no parameters.
  // AB#ST-039, criterion 1: read in a read-only transaction.
  listRecipientGridGrants(): RecipientGridGrant[] {
    return this.readTransaction(() => this.recipientGridRows());
  }

  // AB#ST-039, criterion 1 (TR-ARC-03): one page of the Recipients grid rows (SQL LIMIT and OFFSET, same order as
  // listRecipientGridGrants), with the total number of grants. Read in a read-only transaction.
  listRecipientGridGrantsPage(page: GridPage): PagedRows<RecipientGridGrant> {
    return this.readTransaction(() => {
      const count = this.db.prepare('SELECT COUNT(*) AS n FROM grant_record').get() as unknown as { n: number } | undefined;
      return { rows: this.recipientGridRows(page), total: Number(count?.n ?? 0) };
    });
  }

  // Recipients grid rows; with a page, only the requested rows are read (and only their active alerts).
  private recipientGridRows(page?: GridPage): RecipientGridGrant[] {
    const p = page === undefined ? undefined : normalizePage(page);
    const limitSql = p === undefined ? '' : ' LIMIT ? OFFSET ?';
    const rows = this.db
      .prepare(
        `SELECT id, recipient, recipient_state AS recipientState, business_type AS businessType, uei,
                uei_expiration_date AS ueiExpirationDate, status, portfolio, region,
                grant_program AS grantProgram, program_office AS programOffice
         FROM grant_record ORDER BY recipient, fain, id${limitSql}`
      )
      .all(...(p === undefined ? [] : [p.limit, p.offset])) as unknown as {
      id: number; recipient: string; recipientState: string; businessType: string; uei: string;
      ueiExpirationDate: string; status: string; portfolio: string; region: string; grantProgram: string; programOffice: string;
    }[];
    const alertsByGrant = new Map<number, string[]>();
    const addAlert = (grantId: number, alert: string): void => {
      const list = alertsByGrant.get(grantId) ?? [];
      if (!list.includes(alert)) alertsByGrant.set(grantId, [...list, alert]);
    };
    // AB#FIX-02, criterion 1: the badges read the active alerts of GMPA_ALERT (every grant, or only the grants of this page).
    const alertGrantIds = p === undefined ? undefined : rows.map((r) => Number(r.id));
    for (const a of this.activeAlertRows(alertGrantIds)) addAlert(a.grantId, a.alert);
    return rows.map((r) => ({
      id: Number(r.id),
      recipient: String(r.recipient ?? ''),
      recipientState: String(r.recipientState ?? ''),
      businessType: String(r.businessType ?? ''),
      uei: String(r.uei ?? ''),
      ueiExpirationDate: String(r.ueiExpirationDate ?? ''),
      status: grantStatusValue(r.status),
      portfolio: String(r.portfolio ?? ''),
      region: String(r.region ?? ''),
      grantProgram: String(r.grantProgram ?? ''),
      programOffice: String(r.programOffice ?? ''),
      alerts: alertsByGrant.get(Number(r.id)) ?? [],
    }));
  }

  // AB#PAM-10, round 4 (FR-REC-02, NFR-PRF): the Recipients grid query. Grants are grouped by recipient name and UEI (a grant with no
  // name is grouped by its UEI alone). The filters, the search, the Active tab, the sort and the paging all run in the database, so a
  // request reads only the rows of its page. A grant is closed when its readable status is Closed (BR-GEN-11). Values are bound parameters.
  private recipientGridQuery(
    filters: GrantFilters,
    tab: 'active' | 'all',
    keyword: string
  ): { from: string; params: unknown[]; scope: { where: string; params: unknown[] } } {
    // The Alert filter: the two spellings of a UEI window name the same alert (as in recipientGrid.ts, alertMatchKey).
    const alert = filterValues(filters.alert).flatMap((v) => {
      const t = v.toLowerCase();
      const m = /^uei exp(?:iring in)? (\d+) days$/.exec(t);
      return m ? [`uei exp ${m[1]} days`, `uei expiring in ${m[1]} days`] : [t];
    });
    // Every grant (no status restriction: closed grants count as closed); the rows that name neither a recipient nor a UEI are left out.
    const base = this.grantWhere({ ...filters, status: [], alert });
    const scope = { where: `(${base.where}) AND (TRIM(g.recipient) <> '' OR TRIM(g.uei) <> '')`, params: base.params };
    const groups = `SELECT TRIM(g.recipient) AS name, TRIM(g.uei) AS uei,
        MIN(CASE WHEN TRIM(g.recipient_state) <> '' THEN TRIM(g.recipient_state) END) AS recipientState,
        MIN(CASE WHEN TRIM(g.business_type) <> '' THEN TRIM(g.business_type) END) AS businessType,
        MIN(CASE WHEN TRIM(g.uei_expiration_date) <> '' THEN TRIM(g.uei_expiration_date) END) AS expiration,
        SUM(CASE WHEN LOWER(TRIM(g.status)) IN ('c', 'closed') THEN 0 ELSE 1 END) AS activeGrants,
        SUM(CASE WHEN LOWER(TRIM(g.status)) IN ('c', 'closed') THEN 1 ELSE 0 END) AS closedGrants
       FROM grant_record g
      WHERE ${scope.where}
      GROUP BY TRIM(g.recipient), TRIM(g.uei)`;
    const clauses: string[] = [];
    const params: unknown[] = [...scope.params];
    // AB#ST-024, criterion 4: the Active tab keeps the recipients with at least one grant that is not CLOSED.
    if (tab === 'active') clauses.push('grp.activeGrants > 0');
    // The search matches the recipient name and the UEI (case-insensitive).
    const kw = keyword.trim().toLowerCase();
    if (kw !== '') {
      const like = `%${kw.replace(/[!%_]/g, (m) => `!${m}`)}%`;
      clauses.push("(LOWER(grp.name) LIKE ? ESCAPE '!' OR LOWER(grp.uei) LIKE ? ESCAPE '!')");
      params.push(like, like);
    }
    return { from: `(${groups}) grp WHERE ${clauses.length === 0 ? '1 = 1' : clauses.join(' AND ')}`, params, scope };
  }

  // AB#PAM-10, round 4 (NFR-PRF): the number of Recipients grid rows for the filters, tab and search (counted in SQL).
  countRecipientGridGroups(filters: GrantFilters, tab: 'active' | 'all', keyword: string): number {
    return this.readTransaction(() => {
      const q = this.recipientGridQuery(filters, tab, keyword);
      const row = this.db.prepare(`SELECT COUNT(*) AS n FROM ${q.from}`).get(...q.params) as unknown as { n: number } | undefined;
      return Number(row?.n ?? 0);
    });
  }

  // AB#PAM-10, round 4 (FR-REC-02, NFR-PRF): one page of the Recipients grid rows, sorted by display name then UEI, read in SQL
  // (LIMIT and OFFSET). The active alerts are read for the page's rows only, with the grant id list bound in SQL.
  listRecipientGridPage(filters: GrantFilters, tab: 'active' | 'all', keyword: string, page: GridPage): RecipientGridGroup[] {
    if (!(page.limit > 0)) return [];
    return this.readTransaction(() => {
      const q = this.recipientGridQuery(filters, tab, keyword);
      const rows = this.db
        .prepare(
          `SELECT grp.name AS name, grp.uei AS uei, grp.recipientState AS recipientState, grp.businessType AS businessType,
                  grp.expiration AS expiration, grp.activeGrants AS activeGrants, grp.closedGrants AS closedGrants
             FROM ${q.from}
            ORDER BY (CASE WHEN grp.name <> '' THEN grp.name ELSE '[No Recipient Name] for UEI ' || grp.uei END) COLLATE NOCASE,
                     grp.uei COLLATE NOCASE
            LIMIT ? OFFSET ?`
        )
        .all(...q.params, Math.trunc(page.limit), Math.max(0, Math.trunc(page.offset))) as unknown as {
        name: string; uei: string; recipientState: string; businessType: string; expiration: string; activeGrants: number; closedGrants: number;
      }[];
      const idsStmt = this.db.prepare(
        `SELECT g.id AS id FROM grant_record g WHERE ${q.scope.where} AND TRIM(g.recipient) = ? AND TRIM(g.uei) = ?`
      );
      return rows.map((r): RecipientGridGroup => {
        const name = String(r.name ?? '');
        const uei = String(r.uei ?? '');
        const ids = (idsStmt.all(...q.scope.params, name, uei) as unknown as { id: number }[]).map((x) => Number(x.id));
        return {
          name,
          uei,
          recipientState: String(r.recipientState ?? ''),
          businessType: String(r.businessType ?? ''),
          expiration: String(r.expiration ?? ''),
          activeGrants: Number(r.activeGrants),
          closedGrants: Number(r.closedGrants),
          alerts: [...new Set(this.activeAlertRows(ids).map((a) => a.alert))],
        };
      });
    });
  }

  // AB#PAM-10, round 4 (FR-REC-01, NFR-PRF): the counts behind the Recipients metric tiles and donuts, read in SQL. Recipients are the
  // recipients with a grant that is not CLOSED (the default grant statuses, as listRecipients), grouped by recipient name and UEI, so
  // same-name recipients with different UEIs stay separate (AB#PAM-10, criterion 5). The business type of each recipient is the first
  // non-blank one in grant order (fain, id), else blank. The most urgent UEI alert of each recipient is read on the grant's FAIN.
  recipientMetricAggregates(): {
    recipients: number;
    grants: number;
    businessTypes: { label: string; count: number }[];
    ueiUrgency: { urgency: number; count: number }[];
  } {
    return this.readTransaction(() => {
      const scope = this.grantWhere({});
      const where = scope.where;
      const params = scope.params;
      const totals = this.db
        .prepare(
          `SELECT COUNT(*) AS recipients, COALESCE(SUM(n), 0) AS grants
             FROM (SELECT COUNT(*) AS n FROM grant_record g WHERE ${where} GROUP BY TRIM(g.recipient), TRIM(g.uei))`
        )
        .get(...params) as unknown as { recipients: number; grants: number };
      // AB#PAM-10, criterion 6 / round 4: the first grant of each recipient (name and UEI) whose business type is not blank, in
      // grant order (fain, id). A recipient with no business type recorded gets an empty label (the caller names it).
      const types = this.db
        .prepare(
          `SELECT COALESCE(bt, '') AS label, COUNT(*) AS count
             FROM (SELECT bt, rn FROM (
                     SELECT TRIM(g.business_type) AS bt,
                            ROW_NUMBER() OVER (PARTITION BY TRIM(g.recipient), TRIM(g.uei)
                                               ORDER BY CASE WHEN TRIM(g.business_type) <> '' THEN 0 ELSE 1 END, g.fain, g.id) AS rn
                       FROM grant_record g WHERE ${where}))
            WHERE rn = 1
            GROUP BY label`
        )
        .all(...params) as unknown as { label: string; count: number }[];
      // UEI status: 1 = Expiring 120 Days, 2 = Expiring 60 Days, 3 = Expiring 30 Days, 4 = Expired (the most urgent per recipient).
      const ueiUrgency = this.alertTablesExist()
        ? (this.db
            .prepare(
              `SELECT urg AS urgency, COUNT(*) AS count FROM (
                 SELECT MAX(CASE t.NAME WHEN 'UEI Exp 120 Days' THEN 1 WHEN 'UEI Exp 60 Days' THEN 2 WHEN 'UEI Exp 30 Days' THEN 3
                                        WHEN 'UEI Expired' THEN 4 ELSE 0 END) AS urg
                   FROM grant_record g
                   JOIN GMPA_ALERT a ON a.GRANT_FAIN = g.fain
                   JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE
                  WHERE ${where} AND t.NAME IN ('UEI Exp 120 Days', 'UEI Exp 60 Days', 'UEI Exp 30 Days', 'UEI Expired')
                  GROUP BY TRIM(g.recipient), TRIM(g.uei))
                WHERE urg > 0
                GROUP BY urg`
            )
            .all(...params) as unknown as { urgency: number; count: number }[])
        : [];
      return {
        recipients: Number(totals.recipients),
        grants: Number(totals.grants),
        businessTypes: types.map((t) => ({ label: String(t.label ?? ''), count: Number(t.count) })),
        ueiUrgency: ueiUrgency.map((u) => ({ urgency: Number(u.urgency), count: Number(u.count) })),
      };
    });
  }

  // AB#PAM-10, round 4 (FR-REC-02, NFR-PRF): the distinct values of each Recipients grid filter, read in SQL (every grant, closed
  // grants included, as the grid's choices always were). Alert choices are the alert names of the grants' FAINs.
  listRecipientGridChoices(): Record<'portfolio' | 'region' | 'grantProgram' | 'programOffice' | 'recipientState' | 'businessType' | 'alert', string[]> {
    const distinct = (column: string): string[] =>
      (this.db.prepare(`SELECT DISTINCT TRIM(${column}) AS v FROM grant_record`).all() as unknown as { v: string }[]).map((r) => String(r.v ?? ''));
    const alert = this.alertTablesExist()
      ? (this.db
          .prepare(
            `SELECT DISTINCT t.NAME AS v FROM GMPA_ALERT a
               JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE
               JOIN grant_record g ON g.fain = a.GRANT_FAIN`
          )
          .all() as unknown as { v: string }[]).map((r) => String(r.v ?? ''))
      : [];
    return {
      portfolio: distinct('portfolio'),
      region: distinct('region'),
      grantProgram: distinct('grant_program'),
      programOffice: distinct('program_office'),
      recipientState: distinct('recipient_state'),
      businessType: distinct('business_type'),
      alert,
    };
  }

  // ST-003 AC5: assignments for every active grant of a recipient, grouped by FAIN.
  listRecipientAssignments(recipient: string): { fain: string; assignments: Assignment[] }[] {
    return this.listGrants()
      .filter((g) => g.recipient === recipient)
      .map((g) => ({ fain: g.fain, assignments: this.listAssignments(g.id) }));
  }

  // AB#ST-003, criterion 1: Contact Detail is keyed by name and email, but the By Recipient rows carry names only.
  // This maps each contact name to the email of its assignment (first by id). Names without an email are left out.
  listContactEmailsByName(): Map<string, string> {
    const rows = this.db
      .prepare("SELECT name, email FROM grant_assignment WHERE email <> '' ORDER BY id")
      .all() as unknown as { name: string; email: string }[];
    const byName = new Map<string, string>();
    for (const r of rows) {
      if (!byName.has(r.name)) byName.set(r.name, r.email);
    }
    return byName;
  }

  // AB#ST-003, criterion 1: the assignments of every grant, keyed by grant id (roles expanded, in stored order). The
  // By Recipient view matches each contact name to the email of its own assignment, so a name shared by two contacts
  // keeps its own email, and a contact without an email is still identified (by an empty email).
  listAssignmentsByGrant(): Map<number, Assignment[]> {
    const rows = this.db
      .prepare(
        'SELECT grant_id AS grantId, role, name, phone, email, start_date AS startDate, end_date AS endDate FROM grant_assignment ORDER BY id'
      )
      .all() as unknown as ({ grantId: number } & Assignment)[];
    const byGrant = new Map<number, Assignment[]>();
    for (const { grantId, ...a } of expandRoles(rows)) {
      const list = byGrant.get(grantId) ?? [];
      list.push(a);
      byGrant.set(grantId, list);
    }
    return byGrant;
  }

  // AB#ST-014, criterion 1 (FR-GDP-03): the current document of each grant, with its PMS budget period (grant_document_budget).
  // The current document is the one whose budget period holds today; otherwise the most recently added one. Grants with no
  // budget row have none. Parameterized; no input is read here.
  // AB#ST-015, criterion 1 (NFR-PRF-02): with a scope (the grant id subquery and its bound values) only the budgets of those grants are read.
  private currentBudgetByGrant(
    today: string = new Date().toISOString().slice(0, 10),
    scope?: { sql: string; params: unknown[] }
  ): Map<number, { documentNumber: string; budgetStart: string; budgetEnd: string }> {
    const select = 'SELECT grant_id AS grantId, document_number AS documentNumber, budget_start AS budgetStart, budget_end AS budgetEnd FROM grant_document_budget';
    const rows = (scope
      ? this.db.prepare(`${select} WHERE grant_id IN (${scope.sql}) ORDER BY id`).all(...scope.params)
      : this.db.prepare(`${select} ORDER BY id`).all()) as unknown as { grantId: number; documentNumber: string; budgetStart: string; budgetEnd: string }[];
    const picked = new Map<number, { row: { documentNumber: string; budgetStart: string; budgetEnd: string }; holds: boolean }>();
    for (const r of rows) {
      const start = String(r.budgetStart ?? '').trim().slice(0, 10);
      const end = String(r.budgetEnd ?? '').trim().slice(0, 10);
      const holds = (start === '' || start <= today) && (end === '' || end >= today);
      const prev = picked.get(Number(r.grantId));
      if (!prev || holds || !prev.holds) {
        picked.set(Number(r.grantId), {
          row: { documentNumber: String(r.documentNumber ?? '').trim(), budgetStart: start, budgetEnd: end },
          holds,
        });
      }
    }
    return new Map([...picked].map(([id, v]): [number, { documentNumber: string; budgetStart: string; budgetEnd: string }] => [id, v.row]));
  }

  // ST-002 AC1/AC2: By Grant rows, excluding CLOSED grants, with filters.
  // AB#ST-039, criterion 1: read in a read-only transaction.
  listGrants(filters: GrantFilters = {}): GrantRow[] {
    return this.readTransaction(() => this.grantRows(filters));
  }

  // AB#ST-039, criterion 1 (TR-ARC-03): one page of the By Grant rows (SQL LIMIT and OFFSET, same order as listGrants), with the
  // total number of matching grants. Read in a read-only transaction.
  // AB#PAM-10, criterion 4 (FR-GDP-10) / round 2: exceptId leaves one grant out in SQL (the grant's own row is not one of its
  // associations), so the total and the page both count only the other grants.
  listGrantsPage(filters: GrantFilters, page: GridPage, exceptId?: number): PagedRows<GrantRow> {
    return this.readTransaction(() => ({
      rows: this.grantRows(filters, undefined, page, exceptId),
      total: this.grantCount(filters, exceptId),
    }));
  }

  // Number of grants matching the filters (the same filters as grantRows, without paging).
  private grantCount(filters: GrantFilters, exceptId?: number): number {
    const { where, params } = this.grantWhere(filters, undefined, exceptId);
    const row = this.db
      .prepare(`SELECT COUNT(*) AS n FROM grant_record g WHERE ${where}`)
      .get(...params) as unknown as { n: number } | undefined;
    return Number(row?.n ?? 0);
  }

  // AB#ST-015, criterion 1 (NFR-PRF-02): the grant filters are applied by the database (bound parameters, indexed where a
  // lookup applies), so a request reads only the grants that match, and only their own assignments, budgets and alerts.
  // Matching rules are the same as the in-memory ones they replace (filterMatches, the alert any-match, grantStatusValue).
  private grantWhere(filters: GrantFilters, grantId?: number, exceptId?: number): { where: string; params: unknown[] } {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (grantId !== undefined) {
      clauses.push('g.id = ?');
      params.push(grantId);
    }
    if (exceptId !== undefined) {
      clauses.push('g.id <> ?');
      params.push(exceptId);
    }
    // AB#ST-012, criterion 1: when no status filter is given, the page defaults apply (closed grants are left out). A
    // given status filter shows the grants of the selected statuses; an empty selection applies no status restriction.
    // Readable statuses map to the stored PMS codes or names (grantStatusValue); Unknown is every other stored value.
    const statusValues: string[] = filters.status === undefined ? [...GRANT_STATUS_DEFAULTS] : filterValues(filters.status);
    const statuses = statusValues.map((s) => s.toLowerCase());
    if (statuses.length > 0) {
      const raw: string[] = [];
      let unknown = false;
      for (const s of statuses) {
        if (s === 'unknown') unknown = true;
        else raw.push(...(GRANT_STATUS_STORED_VALUES[s] ?? []));
      }
      const parts: string[] = [];
      if (raw.length > 0) {
        parts.push(`LOWER(TRIM(g.status)) IN (${raw.map(() => '?').join(', ')})`);
        params.push(...raw);
      }
      if (unknown) {
        parts.push(`LOWER(TRIM(g.status)) NOT IN (${KNOWN_STORED_STATUS_VALUES.map(() => '?').join(', ')})`);
        params.push(...KNOWN_STORED_STATUS_VALUES);
      }
      clauses.push(parts.length === 0 ? '0 = 1' : `(${parts.join(' OR ')})`);
    }
    // AB#ST-010, AC5 / AB#ST-012, FR-GRID-02: multi-select (exact, any of the selected values) or text (contains) filters.
    const textFilter = (column: string, v: FilterValue | undefined): void => {
      if (Array.isArray(v)) {
        const wanted = filterValues(v).map((x) => x.toLowerCase());
        if (wanted.length === 0) return;
        clauses.push(`LOWER(TRIM(${column})) IN (${wanted.map(() => '?').join(', ')})`);
        params.push(...wanted);
      } else if (v) {
        // '!' is the LIKE escape character.
        const term = v.trim().toLowerCase().replace(/[!%_]/g, (m) => `!${m}`);
        clauses.push(`LOWER(${column}) LIKE ? ESCAPE '!'`);
        params.push(`%${term}%`);
      }
    };
    textFilter('g.portfolio', filters.portfolio);
    textFilter('g.region', filters.region);
    textFilter('g.grant_program', filters.grantProgram);
    textFilter('g.program_office', filters.programOffice);
    textFilter('g.recipient', filters.recipient);
    textFilter('g.gs_module', filters.gsModule);
    textFilter('g.project_period_end', filters.projectEnd);
    textFilter('g.recipient_state', filters.recipientState);
    textFilter('g.business_type', filters.businessType);
    // AB#PAM-10, criterion 2-3: the exact recipient name and UEI of Recipient Detail (bound parameters; trimmed like the grid).
    if (filters.exactRecipient !== undefined) {
      clauses.push('TRIM(g.recipient) = ?');
      params.push(filters.exactRecipient.trim());
    }
    if (filters.exactUei !== undefined) {
      clauses.push('TRIM(g.uei) = ?');
      params.push(filters.exactUei.trim());
    }
    // AB#ST-010, AC5 (Alert filter): a grant matches when one of its active alert types is selected.
    const alertWanted = filterValues(filters.alert).map((x) => x.toLowerCase());
    if (alertWanted.length > 0) {
      // AB#FIX-02, criterion 1: a grant matches when one of its active alerts (GMPA_ALERT, by type name) is selected: an alert on its
      // FAIN, or an SF-425 or document alert on one of its document numbers.
      if (this.alertTablesExist()) {
        const named = alertWanted.map(() => '?').join(', ');
        clauses.push(
          `g.id IN (SELECT g2.id FROM grant_record g2 JOIN GMPA_ALERT a ON a.GRANT_FAIN = g2.fain
                    JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE WHERE LOWER(TRIM(t.NAME)) IN (${named})
                    UNION
                    SELECT d.grant_id FROM (SELECT grant_id, document_number FROM grant_document_budget
                                            UNION SELECT grant_id, document_number FROM grant_ffr_report) d
                    JOIN GMPA_ALERT a ON a.SUBJECT_KEY = d.document_number AND a.SUBJECT_KIND IN ('SF425', 'DOCUMENT')
                    JOIN grant_record g3 ON g3.id = d.grant_id AND g3.fain = a.GRANT_FAIN
                    JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE WHERE LOWER(TRIM(t.NAME)) IN (${named}))`
        );
        params.push(...alertWanted, ...alertWanted);
      } else {
        clauses.push('0 = 1');
      }
    }
    // AB#ST-039, criterion 1 (NFR-PRF-02): the role filters (GMS, GMO, PO, PAO, AO, PI/PD) are matched in SQL against the grant's
    // assignments, so a page of grants is limited by the database. A grant matches when one of its assignments holds the role
    // and a name that passes the filter (the same rules as filterMatches).
    const roleFilters: [GrantRole, FilterValue | undefined][] = [
      ['GMS', filters.gms],
      ['GMO', filters.gmo],
      ['PO', filters.po],
      ['PAO', filters.pao],
      ['AO', filters.ao],
      ['PI/PD', filters.pipd],
    ];
    for (const [role, f] of roleFilters) {
      if (filterValues(f).length === 0) continue;
      // Stored roles are comma-separated; the role must be one whole value of the list (case-sensitive, as in expandRoles).
      params.push(`,${role},`);
      let nameTest: string;
      if (Array.isArray(f)) {
        const wanted = filterValues(f).map((x) => x.toLowerCase());
        nameTest = `LOWER(TRIM(a.name)) IN (${wanted.map(() => '?').join(', ')})`;
        params.push(...wanted);
      } else {
        const term = (f ?? '').trim().toLowerCase().replace(/[!%_]/g, (m) => `!${m}`);
        nameTest = "LOWER(a.name) LIKE ? ESCAPE '!'";
        params.push(`%${term}%`);
      }
      clauses.push(
        `EXISTS (SELECT 1 FROM grant_assignment a WHERE a.grant_id = g.id AND INSTR(',' || REPLACE(a.role, ' ', '') || ',', ?) > 0 AND ${nameTest})`
      );
    }
    return { where: clauses.length === 0 ? '1 = 1' : clauses.join(' AND '), params };
  }

  // Grant rows of the filters (or of one grant id), CLOSED grants left out by the status defaults.
  private grantRows(filters: GrantFilters, grantId?: number, page?: GridPage, exceptId?: number): GrantRow[] {
    const { where, params } = this.grantWhere(filters, grantId, exceptId);
    // AB#ST-039, criterion 1 (TR-ARC-03): a page is limited in SQL (LIMIT and OFFSET) in the same order as the full list.
    const p = page === undefined ? undefined : normalizePage(page);
    const limitSql = p === undefined ? '' : ' LIMIT ? OFFSET ?';
    const gridParams: unknown[] = p === undefined ? params : [...params, p.limit, p.offset];
    const scope = { sql: `SELECT g.id FROM grant_record g WHERE ${where} ORDER BY g.fain, g.id${limitSql}`, params: gridParams };
    const grants = this.db
      .prepare(
        `SELECT g.id AS id, g.fain AS fain, g.recipient AS recipient, g.region AS region, g.grant_program AS grantProgram,
                g.program_office AS programOffice, g.gs_module AS gsModule, g.status AS status, g.portfolio AS portfolio,
                g.recipient_state AS recipientState, g.business_type AS businessType,
                g.project_period_end AS projectPeriodEnd, g.budget_period_end AS budgetPeriodEnd,
                g.project_period_start AS projectPeriodStart, g.funding_opportunity_number AS fundingOpportunityNumber
         FROM grant_record g WHERE ${where} ORDER BY g.fain, g.id${limitSql}`
      )
      .all(...gridParams) as unknown as (Omit<GrantRow, 'people' | 'status'> & { status: string; portfolio: string; recipientState: string; businessType: string })[];
    const currentBudget = this.currentBudgetByGrant(undefined, scope);
    const assignments = this.db
      .prepare(`SELECT grant_id AS grantId, role, name FROM grant_assignment WHERE grant_id IN (${scope.sql}) ORDER BY name`)
      .all(...gridParams) as unknown as { grantId: number; role: string; name: string }[];
    // AB#ST-015, criterion 1 (NFR-PRF-02): the expanded assignments grouped by grant in one pass, so each grant reads only its
    // own assignments (the work grows with grants plus assignments, not grants times assignments).
    const expandedByGrant = new Map<number, { role: string; name: string }[]>();
    for (const a of expandRoles(assignments)) {
      const list = expandedByGrant.get(a.grantId) ?? [];
      list.push(a);
      expandedByGrant.set(a.grantId, list);
    }
    const rows: GrantRow[] = grants.map((g) => {
      const people = { GMS: [], GMO: [], PO: [], PAO: [], AO: [], 'PI/PD': [] } as Record<GrantRole, string[]>;
      for (const a of expandedByGrant.get(g.id) ?? []) {
        // AB#FIX-10, criterion 5: a long role name (e.g. "GMS Assignment") lists the name under its role code.
        const code = grantRoleCode(a.role);
        if (code in people) people[code as GrantRole].push(a.name);
      }
      for (const r of GRANT_ROLES) people[r].sort((x, y) => x.localeCompare(y));
      return {
        id: g.id, fain: g.fain, recipient: g.recipient, region: g.region, grantProgram: g.grantProgram,
        programOffice: g.programOffice, gsModule: g.gsModule, people,
        // AB#ST-010, AC4 (BR-GEN-01): the readable status; AC1 / FR-GRT-03: the period end dates.
        status: grantStatusValue(g.status),
        projectPeriodEnd: g.projectPeriodEnd ?? '',
        budgetPeriodEnd: g.budgetPeriodEnd ?? '',
        // AB#ST-014, criterion 1 (FR-GDP-03): the Grant Summary card's fields. Without a budget row the grant's own
        // budget period end is the current one (no start is recorded).
        fundingOpportunityNumber: g.fundingOpportunityNumber ?? '',
        projectPeriodStart: g.projectPeriodStart ?? '',
        currentDocumentNumber: currentBudget.get(g.id)?.documentNumber ?? '',
        currentBudgetStart: currentBudget.get(g.id)?.budgetStart ?? '',
        currentBudgetEnd: currentBudget.has(g.id) ? (currentBudget.get(g.id)?.budgetEnd ?? '') : (g.budgetPeriodEnd ?? ''),
      };
    });
    // The role filters are applied in SQL (grantWhere), so every row returned here already matches them.
    return rows;
  }

  // AB#P-01, criterion 1 and 3 (FR-GRID-03): the number of SF-425 reports the Reports page lists (every grant, no restriction).
  countAllFfrReports(): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS n FROM grant_ffr_report r JOIN grant_record g ON g.id = r.grant_id')
      .get() as unknown as { n: number } | undefined;
    return Number(row?.n ?? 0);
  }

  // AB#ST-028, criterion 1 (PERM-25): every SF-425 report of every grant, with no row-level restriction by portfolio or
  // assignment. Read-only; the query has no parameters. AB#P-01, criteria 1 and 3: with a page, only that page's rows are
  // read (SQL LIMIT and OFFSET, same order as the full list).
  // AB#PAM-11, criterion 4 (FR-RPT-04): each row also carries the received date, review status, reviewer, days in review and
  // compliance status as recorded (empty or null when not recorded).
  listAllFfrReports(page?: GridPage): {
    fain: string;
    recipient: string;
    documentNumber: string;
    reportingPeriod: string;
    reportingFrequency: string;
    dueDate: string;
    submitted: boolean;
    receivedDate: string;
    reviewStatus: string;
    reviewer: string;
    daysInReview: number | null;
    complianceStatus: string;
  }[] {
    const p = page === undefined ? undefined : normalizePage(page);
    const limitSql = p === undefined ? '' : ' LIMIT ? OFFSET ?';
    const rows = this.db
      .prepare(
        `SELECT g.fain AS fain, g.recipient AS recipient, r.document_number AS documentNumber,
                r.reporting_period AS reportingPeriod, r.reporting_frequency AS reportingFrequency,
                r.due_date AS dueDate, r.submitted AS submitted, r.received_date AS receivedDate,
                r.review_status AS reviewStatus, r.reviewer AS reviewer, r.days_in_review AS daysInReview,
                r.compliance_status AS complianceStatus
         FROM grant_ffr_report r JOIN grant_record g ON g.id = r.grant_id
         ORDER BY r.due_date, g.fain, r.id${limitSql}`
      )
      .all(...(p === undefined ? [] : [p.limit, p.offset])) as unknown as {
      fain: string;
      recipient: string;
      documentNumber: string;
      reportingPeriod: string;
      reportingFrequency: string;
      dueDate: string;
      submitted: number;
      receivedDate: string | null;
      reviewStatus: string | null;
      reviewer: string | null;
      daysInReview: number | null;
      complianceStatus: string | null;
    }[];
    return rows.map((r) => ({
      ...r,
      submitted: Number(r.submitted) === 1,
      receivedDate: String(r.receivedDate ?? ''),
      reviewStatus: String(r.reviewStatus ?? ''),
      reviewer: String(r.reviewer ?? ''),
      daysInReview: r.daysInReview === null || r.daysInReview === undefined ? null : Number(r.daysInReview),
      complianceStatus: String(r.complianceStatus ?? ''),
    }));
  }

  // AB#ST-012, criterion 1: distinct Portfolio values of the not-closed grants (the choices of the Portfolio filter).
  listGrantPortfolios(): string[] {
    return (this.db
      .prepare("SELECT DISTINCT portfolio AS p FROM grant_record WHERE UPPER(TRIM(status)) NOT IN ('CLOSED', 'C')")
      .all() as unknown as { p: string }[]).map((r) => r.p);
  }

  // AB#ST-012, FR-GRID-02: distinct State/Territory or Business Type values of the not-closed grants (the choices of the
  // Recipients filters). The column is picked from a fixed map, never from input.
  listGrantFilterValues(field: 'recipientState' | 'businessType'): string[] {
    const column = field === 'recipientState' ? 'recipient_state' : 'business_type';
    return (this.db
      .prepare(`SELECT DISTINCT ${column} AS v FROM grant_record WHERE UPPER(TRIM(status)) NOT IN ('CLOSED', 'C')`)
      .all() as unknown as { v: string }[]).map((r) => r.v);
  }

  // AB#ST-023, FR-REC-01: the Business Type of each grant's recipient, by grant id (blank when not recorded). No input is read here.
  grantBusinessTypes(): Map<number, string> {
    const rows = this.db
      .prepare('SELECT id, business_type AS businessType FROM grant_record ORDER BY id')
      .all() as unknown as { id: number; businessType: string }[];
    return new Map(rows.map((r) => [Number(r.id), String(r.businessType ?? '').trim()] as [number, string]));
  }

  // AB#ST-015, criteria 2-3 (FR-GRID-05, PAM_USER_GRID_PREFERENCE): the optional grid columns a user chose for a grid
  // (stored keys, comma-separated); null when the user has chosen none. Parameterized queries only.
  getGridColumns(userEmail: string, gridId: string): string[] | null {
    const row = this.db
      .prepare('SELECT COLUMN_KEYS AS keys FROM PAM_USER_GRID_PREFERENCE WHERE USER_EMAIL = ? AND GRID_ID = ?')
      .get(userEmail.trim().toLowerCase(), gridId) as unknown as { keys: string } | undefined;
    return row === undefined ? null : row.keys.split(',').filter((k) => k !== '');
  }

  // AB#ST-015, AC2/AC3: saves the user's column choice for a grid (one row per user and grid).
  setGridColumns(userEmail: string, gridId: string, keys: string[]): void {
    this.db
      .prepare(
        `INSERT INTO PAM_USER_GRID_PREFERENCE (USER_EMAIL, GRID_ID, COLUMN_KEYS, UPDATED_AT) VALUES (?, ?, ?, ?)
         ON CONFLICT(USER_EMAIL, GRID_ID) DO UPDATE SET COLUMN_KEYS = excluded.COLUMN_KEYS, UPDATED_AT = excluded.UPDATED_AT`
      )
      .run(userEmail.trim().toLowerCase(), gridId, keys.join(','), new Date().toISOString());
  }

  // AB#ST-015, criterion 1: the Portfolio of every grant (the Portfolio column of the Grants grid), keyed by grant id.
  grantPortfolios(): Record<number, string> {
    const rows = this.db.prepare('SELECT id, portfolio FROM grant_record').all() as unknown as { id: number; portfolio: string }[];
    return Object.fromEntries(rows.map((r) => [r.id, r.portfolio]));
  }

  // AB#ST-015, criterion 1 (NFR-PRF-02): one grant, read by its id. AB#P-01, criterion 6 (FR-GEN-03): no status default is applied,
  // so Grant Detail opens for closed grants too (an empty status selection applies no status restriction).
  // AB#ST-039, criterion 1: read in a read-only transaction.
  getGrant(id: number): GrantRow | undefined {
    return this.readTransaction(() => this.grantRows({ status: [] }, id)[0]);
  }

  listAssignments(grantId: number): Assignment[] {
    const rows = this.db
      .prepare(
        'SELECT role, name, phone, email, start_date AS startDate, end_date AS endDate FROM grant_assignment WHERE grant_id = ?'
      )
      .all(grantId) as unknown as Assignment[];
    return sortAssignments(expandRoles(rows));
  }

  // ST-025 criterion 1: assignments of a grant whose role is a primary assignment role.
  listPrimaryAssignments(grantId: number): Assignment[] {
    return this.listAssignments(grantId).filter((a) => isPrimaryAssignment(a.role));
  }

  // AB#PAM-10, criterion 4 (FR-GDP-10): the upcoming and expired assignments of a grant, with their Status (assignmentStatus) and
  // Source. Active assignments are left out. SQL keeps only the rows that can be upcoming or expired (a start after today, an end
  // before today, or a closed grant); the status is then read by assignmentStatus, as on the By Contact view. Parameterized.
  listUpcomingExpiredAssignments(grantId: number, today: string = new Date().toISOString().slice(0, 10)): GrantContactRow[] {
    const rows = this.db
      .prepare(
        `SELECT a.role AS role, a.name AS name, a.phone AS phone, a.email AS email, a.start_date AS startDate,
                a.end_date AS endDate, a.source AS source, g.status AS grantStatus
           FROM grant_assignment a JOIN grant_record g ON g.id = a.grant_id
          WHERE a.grant_id = ?
            AND (UPPER(TRIM(g.status)) IN ('CLOSED', 'C')
                 OR SUBSTR(a.start_date, 1, 10) > ?
                 OR (a.end_date <> '' AND SUBSTR(a.end_date, 1, 10) < ?))
          ORDER BY a.id`
      )
      .all(grantId, today, today) as unknown as {
        role: string; name: string; phone: string; email: string; startDate: string; endDate: string; source: string; grantStatus: string;
      }[];
    return expandRoles(rows)
      .map((r): GrantContactRow => {
        const status = assignmentStatus(r, grantStatusValue(r.grantStatus), today);
        return {
          role: String(r.role),
          name: String(r.name),
          phone: String(r.phone ?? ''),
          email: String(r.email ?? ''),
          startDate: String(r.startDate ?? ''),
          endDate: String(r.endDate ?? ''),
          status,
          statusColor: ASSIGNMENT_STATUS_COLORS[status],
          source: String(r.source ?? ''),
        };
      })
      .filter((r) => r.status !== 'Active');
  }

  // Persists the split for rows written without first/last name (e.g. seeded after construction).
  private backfillNames(): void {
    const unsplit = this.db
      .prepare("SELECT id, name FROM contact WHERE first_name = '' AND last_name = '' AND name <> ''")
      .all() as unknown as { id: number; name: string }[];
    const setSplit = this.db.prepare('UPDATE contact SET first_name = ?, last_name = ? WHERE id = ?');
    for (const r of unsplit) {
      const s = splitName(r.name);
      setSplit.run(s.firstName, s.lastName, r.id);
    }
  }

  list(): Contact[] {
    this.backfillNames();
    const rows = this.db
      .prepare('SELECT id, name, email, first_name AS firstName, last_name AS lastName FROM contact ORDER BY name, id')
      .all() as unknown as Contact[];
    // Rows written without split fields (e.g. seed data) fall back to splitting the combined name.
    return rows.map((r) => (r.firstName === '' && r.lastName === '' ? { ...r, ...splitName(r.name) } : r));
  }

  // AB#ST-009, criterion 1 (NFR-AUD-01): adding a contact writes a contact history row (user, time, new values) in the same
  // transaction as the insert. The actor is the signed-in user name; empty means "System".
  add(input: ContactInput, actor: string = ''): void {
    const s = splitName(input.name);
    const name = input.name.trim();
    const email = input.email.trim();
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      this.db
        .prepare('INSERT INTO contact (name, email, first_name, last_name) VALUES (?, ?, ?, ?)')
        .run(name, email, s.firstName, s.lastName);
      this.writeContactHistory(name, email, 'Contact added', now, actor, 'Contact', '', `Name: ${name}; Email: ${email}`);
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  // AB#ST-009, criterion 1 (NFR-AUD-01): editing a contact writes a contact history row with the user, time, changed fields and
  // their old and new values, in the same transaction as the update. Nothing is written when no value changed.
  update(id: number, input: ContactInput, actor: string = ''): boolean {
    const current = this.db.prepare('SELECT name, email FROM contact WHERE id = ?').get(id) as unknown as
      | { name: string; email: string }
      | undefined;
    if (current === undefined) return false;
    const s = splitName(input.name);
    const name = input.name.trim();
    const email = input.email.trim();
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      const result = this.db
        .prepare('UPDATE contact SET name = ?, email = ?, first_name = ?, last_name = ? WHERE id = ?')
        .run(name, email, s.firstName, s.lastName, id);
      const changed = Number(result.changes) > 0;
      const labels: [string, string, string][] = [
        ['Name', String(current.name), name],
        ['Email', String(current.email), email],
      ];
      const changes = labels.filter(([, o, n]) => o !== n);
      if (changed && changes.length > 0) {
        const text = `Contact edited: ${changes.map(([l, o, n]) => `${l} "${o}" -> "${n}"`).join('; ')}`;
        const oldText = changes.map(([l, o]) => `${l}: ${o}`).join('; ');
        const newText = changes.map(([l, , n]) => `${l}: ${n}`).join('; ');
        this.writeContactHistory(name, email, text, now, actor, changes.map(([l]) => l).join(', '), oldText, newText);
      }
      this.db.exec('COMMIT');
      return changed;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  // AB#ST-009, criterion 1: one contact history row with its user ("System" when empty), time, field and old/new values.
  private writeContactHistory(
    name: string,
    email: string,
    event: string,
    createdAt: string,
    actor: string,
    field: string,
    oldValue: string,
    newValue: string
  ): void {
    this.db
      .prepare('INSERT INTO contact_history (name, email, event, created_at, user_name, field, old_value, new_value) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(name, email, event, createdAt, actor.trim() || 'System', field, oldValue, newValue);
  }
}
