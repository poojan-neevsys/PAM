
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

// AB#PAM-11, criterion 2 (N-03, AC3): the grantor roles a grant's assignment can take when it is added on the bulk Edit Grantor
// Assignment form. The same list is used to read grantor assignments (AssignmentStore.listGrantorAssignments).
export const GRANTOR_ASSIGNMENT_ROLES: readonly string[] = ['GMS', 'GMO', 'PO', 'PAO'];

export function roleSortOrder(role: string): number {
  // AB#R-40, criterion 1: "Grant ADO" ranks with AO (grantRoleCode).
  return ROLE_SORT_RANK.get(grantRoleCode(role)) ?? 7;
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

// BR-ASG-01 as an SQL condition on grant_assignment, for the role columns, filters and exports (the same rule as isActiveAssignment,
// which the No GMS / GMO / PO / PAO alerts use): started and not ended today; a row with no start date needs an end date, so an undated row
// is left out. A row flagged inactive in the source is stored with the end date it got when it was switched off, so its date hides it.
export const CURRENT_ASSIGNMENT_SQL =
  "(start_date <= date('now') AND (end_date >= date('now') OR (end_date = '' AND start_date <> '')))";

// The owners a payment request falls back on: as above, but undated rows are kept, because some open requests have no other owner.
export const OWNER_ASSIGNMENT_SQL = "(start_date = '' OR start_date <= date('now')) AND (end_date = '' OR end_date >= date('now'))";

// AB#R-39, criterion 1: today's calendar date (yyyy-mm-dd) in US Eastern time, the date a new contact assignment starts on.
const EASTERN_DAY_PARTS = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
export function easternToday(now: Date = new Date()): string {
  const parts = EASTERN_DAY_PARTS.formatToParts(now);
  const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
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
export function expandRoles<T extends { role: string }>(rows: T[]): T[] {
  return rows.flatMap((r) => {
    const list = parseRoles(r.role);
    return list.length <= 1 ? [{ ...r, role: list[0] ?? '' }] : list.map((role) => ({ ...r, role }));
  });
}

// ST-025 criterion 1: primary if any held role is a primary assignment role.
export function isPrimaryAssignment(a: { role?: string | readonly string[] | null; roles?: string | readonly string[] | null } | string | readonly string[] | null | undefined): boolean {
  const src = a !== null && typeof a === 'object' && !Array.isArray(a) ? ((a as { role?: unknown; roles?: unknown }).roles ?? (a as { role?: unknown }).role) : a;
  return parseRoles(src as string | readonly string[] | null | undefined).some(
    // AB#R-40, criterion 2: "Grant ADO" counts as AO (grantRoleCode), so it is a main role too.
    (r) => (PRIMARY_ASSIGNMENT_ROLES as readonly string[]).includes(r) || PRIMARY_ROLE_CODES.includes(grantRoleCode(r))
  );
}

// Stored role values (GRANT_ROLES codes, plus ADO) of the primary assignment roles.
const PRIMARY_ROLE_CODES: readonly string[] = ['GMS', 'GMO', 'PO', 'PAO', 'PI/PD', 'AO', 'ADO'];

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

// AB#R-40, criterion 1 (BR-GEN-07): "Grant ADO" (and the stored "ADO") is the AO role. People already stored as "AO" keep it.
const AO_ROLE_ALIASES: Record<string, string> = {
  'Grant ADO': 'AO',
  ADO: 'AO',
};
const ROLE_CODE_ALIASES: Record<string, string> = { ...LONG_ROLE_CODES, ...AO_ROLE_ALIASES };

export function grantRoleCode(role: string): string {
  return ROLE_CODE_ALIASES[role.trim()] ?? role;
}

// AB#R-40, criterion 1: every stored role spelling that counts toward a grant role code (the code itself and its long or alias names).
// Spaces are removed, as the SQL role matches compare them (REPLACE(role, ' ', '')).
export function roleSpellings(code: string): string[] {
  const spellings = [code, ...Object.keys(ROLE_CODE_ALIASES).filter((k) => ROLE_CODE_ALIASES[k] === code)];
  return [...new Set(spellings.map((s) => s.replace(/ /g, '')))];
}

export interface Assignment {
  role: string;
  name: string;
  phone: string;
  email: string;
  startDate: string;
  endDate: string;
}

// ST-002 AC4: alphabetical within a role; AC3: ordered GMS, GMO, PO, PAO, AO, PI/PD.
// AB#ST-017, BR-GEN-07 / AC4: the shared role sort order (roleSortOrder: ADO/AO share rank 5, others last).
export function sortAssignments(list: Assignment[]): Assignment[] {
  return [...list].sort(
    (a, b) => roleSortOrder(a.role) - roleSortOrder(b.role) || a.name.localeCompare(b.name)
  );
}
