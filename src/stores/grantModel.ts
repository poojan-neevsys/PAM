import { AssignmentStatus, GrantRole } from './assignmentModel';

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
  // AB#PAM-12, criterion 3: the grant's GrantSolutions module ("GMM" or "MGM"); empty when not recorded.
  gsModule: string;
  alerts: string[];
  // AB#ST-004, BR-MET-05: the earliest start day (yyyy-mm-dd) of each active alert that has one, keyed by alert.
  alertSince?: Record<string, string>;
  budgetPeriodEnd: string;
  projectPeriodEnd: string;
  noteTags: string[];
}

// Trimmed, non-empty values without repeats, in their first-seen order.
export function uniqueText(values: readonly string[]): string[] {
  return [...new Set(values.map((v) => v.trim()).filter((v) => v !== ''))];
}

// AB#ST-012, FR-GRID-02: a filter takes one text value, or the list of values selected in its multi-select.
export type FilterValue = string | string[];

// The selected values of one filter, trimmed, without blank entries. A single string is read as one value.
export function filterValues(v: FilterValue | undefined): string[] {
  const list = Array.isArray(v) ? v : v === undefined ? [] : [v];
  return list.map((x) => x.trim()).filter((x) => x !== '');
}

// AB#PAM-11, criterion 6 (AC6, FR-FLT-04): a people filter value is "Name (email)" (one entry per staff member), or a plain name.
// The people are matched by name, so the name is the part before the email. A value without a trailing "(email)" is the name.
export function peopleFilterName(value: string): string {
  const v = value.trim();
  const m = /^(.*\S)\s+\([^()\s]+@[^()\s]+\)$/.exec(v);
  return m ? m[1] : v;
}

// AB#ST-012, criteria 1-2: a multi-select filter matches a field equal to any selected value (OR within the filter; the
// callers combine the filters with AND). A single text value keeps the contains match of the text filters.
export function filterMatches(field: string, v: FilterValue | undefined): boolean {
  if (Array.isArray(v)) {
    const wanted = filterValues(v).map((x) => x.toLowerCase());
    return wanted.length === 0 || wanted.includes(field.trim().toLowerCase());
  }
  return !v || field.toLowerCase().includes(v.trim().toLowerCase());
}

// AB#ST-012, criterion 1 (Grants Status): the status values of the Grants filter. A missing (blank) status is Unknown.
export const GRANT_STATUS_OPTIONS: readonly string[] = ['Open', 'Pending', 'Reopened', 'Unknown', 'Closed'];

// AB#ST-012, criterion 1 / AB#PAM-11, criterion 7 (AC7): the Grants Status values a Grants page starts with (Closed is not among them).
export const GRANT_STATUS_DEFAULTS: readonly string[] = ['Open', 'Pending', 'Reopened'];

// AB#ST-012, criterion 1: the store's default when a query gives no status filter at all: every status except Closed (so grants
// with an unrecognised stored status, read as Unknown, are still listed). The Grants page starts from GRANT_STATUS_DEFAULTS instead.
export const GRANT_STATUS_STORE_DEFAULTS: readonly string[] = GRANT_STATUS_OPTIONS.filter((s) => s !== 'Closed');

// AB#ST-015, criterion 1 (NFR-PRF-02): the stored values (lower-case, trimmed) that grantStatusValue reads as each readable
// status, for the status filter in SQL. Unknown is every stored value not listed here (see grantWhere).
export const GRANT_STATUS_STORED_VALUES: Record<string, string[]> = {
  open: ['o', 'open'],
  pending: ['p', 'pending'],
  reopened: ['r', 'reopened'],
  closed: ['c', 'closed'],
};

export const KNOWN_STORED_STATUS_VALUES: string[] = Object.values(GRANT_STATUS_STORED_VALUES).flat();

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
export function normalizePage(page: GridPage): { limit: number; offset: number } {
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
  // AB#ST-010, AC5 (FR-GRT-03): Alert (active alert types) multi-select.
  alert?: FilterValue;
  // AB#PAM-11, criterion 7 (AC7, FR-GRT-03): Project End Date is a date range (yyyy-mm-dd, both ends inclusive, either may be blank).
  projectEndFrom?: string;
  projectEndTo?: string;
  // Legacy exact-value Project End Date filter (no longer set by the Grants page).
  projectEnd?: FilterValue;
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
  // AB#PAM-24, R-80 criterion 4: the Related Grants Search text (contains match on the FAIN or the grant program); blank applies no search.
  keyword?: string;
  // AB#PAM-14, U-08.3 (G-GRT-15, G-GRT-16, AC2-AC3, FR-GRID-04): the grid's sort column (a key of the store's sortable columns;
  // FAIN when not given) and direction. Not a filter: it is read by the grid query and kept by every link of the grid.
  sort?: string;
  sortDir?: 'asc' | 'desc';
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
  // AB#PAM-14, U-16.2 (G-RDP-09, G-RDP-10): the contact's phone, job title and source (empty when not recorded).
  phone: string;
  jobTitle: string;
  source: string;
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

// AB#ST-003, criterion 1 (FR-HOME-03, BR-MET-04): the look-back of the Grant Progress tiles, in days.
export const GRANT_PROGRESS_DAYS = 30;

// AB#ST-003, criterion 1: the four Grant Progress tile counts on Home.
export interface GrantProgressCounts {
  paasCompleted: number;
  nccsCompleted: number;
  sf425Completed: number;
  ueisRenewed: number;
}

// AB#PAM-11, criterion 4 (FR-GDP-03, FR-GDP-06): the grant amounts and periods as stored on the grant record.
export interface GrantStoredFinancials {
  totalAwardAmount: number | null;
  totalObligated: number | null;
  totalDrawnDown: number | null;
  availableBalance: number | null;
  currentBudgetStart: string;
  currentBudgetEnd: string;
  projectPeriodStart: string;
  projectPeriodEnd: string;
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
  // AB#PAM-11, criterion 4 (FR-RPT-04): the stored received date, review status, reviewer, days in review and compliance
  // status of the report (empty, or null for the days, when not recorded).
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

// AB#ST-010, criterion 1 (FR-GEN-09): the grouping values of a Grant Program, Program Office or Portfolio record.
// Column names come from this fixed map, never from input; the value itself is a bound parameter.
export type GroupRecordKind = 'grantProgram' | 'programOffice' | 'portfolio';

export const GROUP_RECORD_COLUMNS: Record<GroupRecordKind, string> = {
  grantProgram: 'grant_program',
  programOffice: 'program_office',
  portfolio: 'portfolio',
};

// AB#ST-020, FR-FLT-02: the Grants filter fields a saved filter can set.
export const SAVED_FILTER_FIELDS: (keyof GrantFilters)[] = ['portfolio', 'region', 'grantProgram', 'programOffice', 'recipient', 'gsModule', 'status', 'gms', 'gmo', 'po', 'pao', 'ao', 'pipd', 'projectEnd', 'alert'];

// AB#ST-019, criterion 2: the grid id of the Grants grid's saved filters (PAM_USER_SAVED_FILTER.GRID_ID).
export const GRANTS_SAVED_FILTER_GRID = 'grants';

// AB#ST-020, criterion 1: the filter values of a stored saved filter (JSON by field name). Unknown fields and blank values
// are dropped; a value that is not valid JSON sets no filter.
export function parseSavedFilterValues(raw: string): GrantFilters {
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

// Rows read in one query, as lists by grant id (in row order).
export function groupByGrant<R extends { grantId: number }, T>(rows: readonly R[], view: (row: R) => T): Map<number, T[]> {
  const byGrant = new Map<number, T[]>();
  for (const r of rows) {
    const list = byGrant.get(r.grantId);
    if (list === undefined) byGrant.set(r.grantId, [view(r)]);
    else list.push(view(r));
  }
  return byGrant;
}
