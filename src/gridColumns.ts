import { grantRoleCode } from './stores/assignmentModel';

// AB#ST-015, FR-GRID-05: the grid whose columns a user picks; the key of its PAM_USER_GRID_PREFERENCE rows (Grants grid).
export const GRANT_GRID_ID = 'grants';

export interface GridColumn {
  key: string;
  label: string;
  // Shown until the user picks otherwise (AB#ST-015, AC1: default columns).
  defaultShown: boolean;
}

// AB#ST-010, AC1 / AC2 (FR-GRT-03): the columns of the Grants grid after the FAIN link column (which is always shown), in grid
// order. Default columns: Alerts, Recipient, Grant Program, Program Office, Project Period, Status, GMS, GMO, PO, PAO.
// Optional columns: Portfolio, Region, GMM/MGM, Grant Type, Grant Sub-Type, Awarding Agency, Funding Agency, Budget Period,
// Current Document Number (and the AO and PI/PD role columns, which stay optional as before).
// Values not stored in PAM (Grant Type, Grant Sub-Type, the agencies, Current Document Number) show an empty value.
export const GRANT_GRID_OPTIONAL_COLUMNS: readonly GridColumn[] = [
  { key: 'alerts', label: 'Alerts', defaultShown: true },
  { key: 'recipient', label: 'Recipient', defaultShown: true },
  { key: 'grantProgram', label: 'Grant Program', defaultShown: true },
  { key: 'programOffice', label: 'Program Office', defaultShown: true },
  { key: 'projectPeriod', label: 'Project Period', defaultShown: true },
  { key: 'status', label: 'Status', defaultShown: true },
  { key: 'GMS', label: 'GMS', defaultShown: true },
  { key: 'GMO', label: 'GMO', defaultShown: true },
  { key: 'PO', label: 'PO', defaultShown: true },
  { key: 'PAO', label: 'PAO', defaultShown: true },
  { key: 'portfolio', label: 'Portfolio', defaultShown: false },
  { key: 'region', label: 'Region', defaultShown: false },
  { key: 'gmmMgm', label: 'GMM/MGM', defaultShown: false },
  { key: 'grantType', label: 'Grant Type', defaultShown: false },
  { key: 'grantSubType', label: 'Grant Sub-Type', defaultShown: false },
  { key: 'awardingAgency', label: 'Awarding Agency', defaultShown: false },
  { key: 'fundingAgency', label: 'Funding Agency', defaultShown: false },
  { key: 'budgetPeriod', label: 'Budget Period', defaultShown: false },
  { key: 'currentDocumentNumber', label: 'Current Document Number', defaultShown: false },
  { key: 'AO', label: 'AO', defaultShown: false },
  { key: 'PI/PD', label: 'PI/PD', defaultShown: false },
];

// AB#ST-017, BR-GEN-07: the sort order of roles everywhere. GMS 1, GMO 2, PO 3, PAO 4, ADO/AO 5, PI/PD 6, others 7.
const ROLE_SORT_RANK: ReadonlyMap<string, number> = new Map([
  ['GMS', 1],
  ['GMO', 2],
  ['PO', 3],
  ['PAO', 4],
  ['ADO', 5],
  ['AO', 5],
  ['PI/PD', 6],
]);

// AB#ST-017, BR-GEN-07 / AC4: the sort rank of a role (others rank 7).
// AB#R-40, criterion 1: "Grant ADO" ranks with AO (grantRoleCode).
export function roleSortOrder(role: string): number {
  return ROLE_SORT_RANK.get(grantRoleCode(role)) ?? 7;
}

// AB#ST-017, AC1/AC4: roles in role sort order; roles with the same rank keep their alphabetical order.
export function sortRoles(roles: readonly string[]): string[] {
  return [...roles].sort((a, b) => roleSortOrder(a) - roleSortOrder(b) || a.localeCompare(b));
}

// AB#ST-015, AC1: the keys of the default columns.
export function defaultGridColumnKeys(): string[] {
  return GRANT_GRID_OPTIONAL_COLUMNS.filter((c) => c.defaultShown).map((c) => c.key);
}

// AB#ST-015, AC2 (server-side check): only known keys are kept, each once, in grid order.
export function parseGridColumnKeys(values: readonly string[]): string[] {
  const wanted = new Set(values);
  return GRANT_GRID_OPTIONAL_COLUMNS.filter((c) => wanted.has(c.key)).map((c) => c.key);
}

// AB#ST-015, AC2/AC3: the optional columns shown for a saved choice; no saved choice (null) gives the default columns.
// A saved empty choice stays empty: only the FAIN record link column is shown.
export function gridColumnKeysFor(saved: readonly string[] | null): string[] {
  return saved === null ? defaultGridColumnKeys() : parseGridColumnKeys(saved);
}

// AB#ST-015, FR-GRID-05: the grid pages that have the column picker. Each page's grid has its own PAM_USER_GRID_PREFERENCE
// id: the Grants grid is GRANT_GRID_ID, and each Related Grants grid of a record page is named by its page path.
export const GRID_PAGE_PATHS: readonly string[] = ['/grants', '/grant-programs', '/program-offices', '/portfolios'];

// AB#ST-015, FR-GRID-05: the PAM_USER_GRID_PREFERENCE grid id of a grid page path (e.g. "/grants" gives "grants").
export function gridIdForPath(path: string): string {
  return path.replace(/^\//, '');
}

// AB#ST-015, FR-GRID-05: the columns the checklist starts with. pick is "all", "default" or "none" (the Select All and
// Select Default links, or the empty selection after a refused save); anything else keeps the current choice.
export function pickerChecked(pick: string | null, current: readonly string[]): string[] {
  if (pick === 'all') return GRANT_GRID_OPTIONAL_COLUMNS.map((c) => c.key);
  if (pick === 'default') return defaultGridColumnKeys();
  if (pick === 'none') return [];
  return [...current];
}
