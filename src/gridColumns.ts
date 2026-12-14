// The grant role codes, in the order of GRANT_ROLES in contactStore.ts. Kept here (not imported) so this module
// loads without the store module and its database and extensionless imports.
const GRANT_ROLE_CODES: readonly string[] = ['GMS', 'GMO', 'PO', 'PAO', 'AO', 'PI/PD'];

// AB#ST-015, FR-GRID-05: the grid whose columns a user picks; the key of its PAM_USER_GRID_PREFERENCE rows (Grants grid).
export const GRANT_GRID_ID = 'grants';

export interface GridColumn {
  key: string;
  label: string;
  // Shown until the user picks otherwise (AB#ST-015, AC1: default columns).
  defaultShown: boolean;
}

// AB#ST-015, AC1 (FR-GRID-05): the extra columns of a grant-based grid. Their values are not stored in PAM yet (see
// ContactsByGrant), so Grant Type, Grant Sub-Type and the agencies show an empty value.
const EXTRA_COLUMNS: GridColumn[] = [
  { key: 'portfolio', label: 'Portfolio', defaultShown: false },
  { key: 'grantType', label: 'Grant Type', defaultShown: false },
  { key: 'grantSubType', label: 'Grant Sub-Type', defaultShown: false },
  { key: 'awardingAgency', label: 'Awarding Agency', defaultShown: false },
  { key: 'fundingAgency', label: 'Funding Agency', defaultShown: false },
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
export function roleSortOrder(role: string): number {
  return ROLE_SORT_RANK.get(role) ?? 7;
}

// AB#ST-017, AC1/AC4: roles in role sort order; roles with the same rank keep their alphabetical order.
export function sortRoles(roles: readonly string[]): string[] {
  return [...roles].sort((a, b) => roleSortOrder(a) - roleSortOrder(b) || a.localeCompare(b));
}

// The role columns of the Grants grid are the default columns, in role sort order (AB#ST-017, AC1).
const ROLE_COLUMNS: GridColumn[] = sortRoles(GRANT_ROLE_CODES).map((r) => ({ key: r, label: r, defaultShown: true }));

// AB#ST-015: every optional column, in grid order. The FAIN record link column is always shown and is not listed.
export const GRANT_GRID_OPTIONAL_COLUMNS: readonly GridColumn[] = [...EXTRA_COLUMNS, ...ROLE_COLUMNS];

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
