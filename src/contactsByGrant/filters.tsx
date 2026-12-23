import { GRANT_STATUS_DEFAULTS, filterValues, parseRoles } from '../contactStore';
import type { GrantFilters, GrantRow } from '../contactStore';

// AB#PAM-10, criterion 2 / criterion 7: the Contacts By Grant route (its own grid; the Grants page keeps /grants).
export const CONTACTS_BY_GRANT_PATH = '/contacts-by-grant';

// AB#PAM-10, criterion 7: the role names the Assignments panels show. A role with no name here keeps its stored code.
const ASSIGNMENT_ROLE_LABELS: Record<string, string> = {
  GMS: 'GMS Assignment',
  GMO: 'GMO Assignment',
  PO: 'PO Assignment',
  PAO: 'PAO Assignment',
  AO: 'AO',
  'PI/PD': 'Grant PI/PD',
};

// AB#PAM-10, criterion 7: the panel text of a stored role ("" when no role is recorded; the caller shows an en dash).
export function assignmentRoleLabel(role: string): string {
  return parseRoles(role).map((r) => ASSIGNMENT_ROLE_LABELS[r] ?? r).join(', ');
}

// AB#ST-012, FR-GRID-02: each Grants filter is a multi-select (Status is the grant's status field).
// AB#ST-018, AC2 (FR-UI-06, 07-grants.md): the Filters in the spec's order. Row 1: PORTFOLIO, REGION, GRANT PROGRAM,
// PROGRAM OFFICE, RECIPIENT, GMM/MGM, STATUS. Row 2: PROJECT END DATE, GMS, GMO, PO, PAO, NOTE TAG, TASK STATUS, ALERT.
// AB#PAM-11, criteria 5-6 (AC6): one filter of a page. search: the list has a search box (the people filters).
export interface FilterField {
  name: keyof GrantFilters;
  label: string;
  search?: boolean;
}

// AB#PAM-11, criterion 7 (AC7): the Project End Date entry is drawn as a from/to date range (projectEndFrom, projectEndTo).
export const PROJECT_END_FIELD = 'projectEnd';

export const FILTER_FIELDS: FilterField[] = [
  { name: 'portfolio', label: 'Portfolio' },
  { name: 'region', label: 'Region' },
  { name: 'grantProgram', label: 'Grant Program' },
  { name: 'programOffice', label: 'Program Office' },
  // AB#ST-010, AC5 (FR-GRT-03): Recipient and GMM/MGM filters.
  { name: 'recipient', label: 'Recipient' },
  { name: 'gsModule', label: 'GMM/MGM' },
  { name: 'status', label: 'Status' },
  // AB#PAM-11, criterion 7 (AC7): Project End Date is a date range.
  { name: PROJECT_END_FIELD, label: 'Project End Date' },
  { name: 'gms', label: 'GMS', search: true },
  { name: 'gmo', label: 'GMO', search: true },
  { name: 'po', label: 'PO', search: true },
  { name: 'pao', label: 'PAO', search: true },
  { name: 'noteTag', label: 'Note Tag' },
  { name: 'taskStatus', label: 'Task Status' },
  { name: 'alert', label: 'Alert' },
];

// AB#PAM-11, criterion 6 (AC6): the Contacts By Grant filters in the story's order (the keyword search comes first, on the page).
export const CONTACTS_BY_GRANT_FILTER_FIELDS: FilterField[] = [
  { name: 'region', label: 'Region' },
  { name: 'grantProgram', label: 'Grant Program' },
  { name: 'programOffice', label: 'Program Office' },
  { name: 'gms', label: 'GMS', search: true },
  { name: 'gmo', label: 'GMO', search: true },
  { name: 'po', label: 'PO', search: true },
  { name: 'pao', label: 'PAO', search: true },
  { name: 'ao', label: 'AO', search: true },
  { name: 'pipd', label: 'PI/PD', search: true },
];

// Every filter a grants page can carry in its query (the query keeps the people filters of both lists).
const ALL_FILTER_FIELDS: FilterField[] = [
  ...FILTER_FIELDS,
  ...CONTACTS_BY_GRANT_FILTER_FIELDS.filter((f) => !FILTER_FIELDS.some((g) => g.name === f.name)),
];

// AB#ST-011, FR-GRID-01: placeholder of the keyword search box on the grids.
export const KEYWORD_PLACEHOLDER = 'Search using keywords...';

// AB#ST-011, criterion 2 / AB#ST-010, AC5 (FR-GRID-01, FR-GRT-03): keyword search over the Grants grid's searchable columns:
// FAIN, Recipient, Grant Program, and the GMS and GMO names. Case-insensitive, matches part of a value; an empty keyword
// matches every grant.
export function matchesGrantKeyword(g: GrantRow, keyword: string): boolean {
  const needle = keyword.trim().toLowerCase();
  if (needle === '') return true;
  return [g.fain, g.recipient, g.grantProgram, ...g.people.GMS, ...g.people.GMO].some((v) => (v ?? '').toLowerCase().includes(needle));
}

// Query string of a grants page: the filter values, the keyword, the grant selected (when given) and any base parameters first.
export function queryFor(filters: GrantFilters, id?: number, base: Record<string, string> = {}, keyword = ''): string {
  const p = new URLSearchParams(base);
  for (const f of ALL_FILTER_FIELDS) {
    // AB#PAM-11, criterion 7 (AC7): the Project End Date range is written below.
    if (f.name === PROJECT_END_FIELD) continue;
    const v = filters[f.name];
    // AB#ST-012, criterion 1: an explicitly empty Grants Status is kept empty (a missing status brings the defaults back).
    if (f.name === 'status' && v !== undefined && filterValues(v).length === 0) p.set('status', '');
    // AB#ST-012, FR-GRID-02: one parameter per selected value.
    for (const x of filterValues(v)) p.append(f.name, x);
  }
  // AB#PAM-11, criterion 7 (AC7): the two bounds of the Project End Date range.
  if (filters.projectEndFrom) p.set('projectEndFrom', filters.projectEndFrom);
  if (filters.projectEndTo) p.set('projectEndTo', filters.projectEndTo);
  if (keyword) p.set('q', keyword);
  if (filters.sort) {
    p.set('sort', filters.sort);
    p.set('dir', filters.sortDir ?? 'asc');
  }
  if (id !== undefined) p.set('grant', String(id));
  const s = p.toString();
  return s ? `?${s}` : '';
}

// AB#ST-020, FR-FLT-02: a saved filter, shown as a chip in the "Filters" row above the search box. `filters` holds the
// filter values the saved filter sets (fields without values are not part of it).
export interface SavedFilter {
  id: number;
  name: string;
  filters: GrantFilters;
}

// AB#ST-021, criterion 1 (FR-FLT-03): the query of a Grants page with the given filters (a saved filter's query). The status
// parameter is always sent, so such a query is never empty: an empty query is a fresh open, which applies the default saved filter.
export function savedFilterQuery(filters: GrantFilters, keyword = ''): string {
  const p = new URLSearchParams(queryFor(filters, undefined, {}, keyword).replace(/^\?/, ''));
  if (!p.has('status')) for (const s of GRANT_STATUS_DEFAULTS) p.append('status', s);
  const s = p.toString();
  return s ? `?${s}` : '';
}

// AB#ST-020, criterion 3: a saved filter is applied when the grid has the values of every filter it sets (in any order).
// The comparison is inline so the function stays self-contained.
export function savedFilterApplied(current: GrantFilters, saved: GrantFilters): boolean {
  const set = FILTER_FIELDS.filter((f) => filterValues(saved[f.name]).length > 0);
  return set.length > 0 && set.every((f) => {
    const x = [...filterValues(current[f.name])].sort();
    const y = [...filterValues(saved[f.name])].sort();
    return x.length === y.length && x.every((v, i) => v === y[i]);
  });
}

// AB#ST-020, criteria 2-3: clicking a saved filter that is not applied sets its filters; clicking an applied one removes them.
// Filters the saved filter does not set are kept.
export function savedFilterToggled(current: GrantFilters, saved: GrantFilters): GrantFilters {
  const applied = savedFilterApplied(current, saved);
  const next: GrantFilters = { ...current };
  for (const f of FILTER_FIELDS) {
    if (filterValues(saved[f.name]).length === 0) continue;
    // AB#ST-020, criterion 3: removing an applied Grants Status keeps the explicit "no status restriction" state (an empty list).
    const removed = f.name === 'status' ? [] : undefined;
    Object.assign(next, { [f.name]: applied ? removed : saved[f.name] });
  }
  return next;
}
