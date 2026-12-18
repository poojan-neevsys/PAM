// AB#ST-003, FR-RPT-02 / BR-ALR-20: the Carryover Alerts report. The rows are the grants with the Carryover Available alert.
// Remaining Amount is read from the grant's Financial Summary lines (active document numbers), with the same rule as the
// Financial Summary (BR-GEN-03, see remainingAmount in financialSummary.ts).
import type { GrantRow } from './contactStore';
import { filterFinancialLines, remainingAmount } from './financialSummary';
import type { PmsFinancialLine } from './financialSummary';
import { TREND_DAYS_DEFAULT } from './metricTrends';

// AB#ST-003, criterion 2 (BR-ALR-20): the alert of the report. Assumption: the stored alert name is this text (the repository
// has no list of alert names for it, as with the other alert tiles).
export const CARRYOVER_ALERT = 'Carryover Available';

const DAY_MS = 24 * 60 * 60 * 1000;

const isCarryoverAlert = (alert: string): boolean => alert.trim().toLowerCase() === CARRYOVER_ALERT.toLowerCase();

// Rounds to cents so that the sums do not show binary floating point noise.
const toCents = (value: number): number => Math.round(value * 100) / 100;

// The UTC time of a yyyy-mm-dd day (the first 10 characters), or null when the text is not a real calendar day.
// Date.parse rolls impossible dates such as 2024-02-31 over to March, so the UTC components are checked to round-trip.
function dayTime(day: string): number | null {
  const s = day.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const t = Date.parse(`${s}T00:00:00Z`);
  if (Number.isNaN(t)) return null;
  const d = new Date(t);
  const roundTrip = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  return roundTrip === s ? t : null;
}

// AB#ST-003, criterion 2: whole days from today to the Project Period End Date (negative once it has passed); null when no end date.
export function daysUntil(endDate: string | undefined, today: string): number | null {
  const end = dayTime(endDate ?? '');
  const now = dayTime(today);
  if (end === null || now === null) return null;
  return Math.round((end - now) / DAY_MS);
}

// One row of the grid, as read from the grant and its Financial Summary lines.
export interface CarryoverAlertRow {
  grantId: number;
  fain: string;
  recipient: string;
  // The filter values of the grant (AB#P-10, criterion 3): portfolio, region, grant program and program office.
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  projectPeriodStart: string;
  projectPeriodEnd: string;
  daysUntilEnd: number | null;
  // Authorized and Remaining Amount of the grant's active document numbers (US dollars).
  authorized: number;
  remaining: number;
  status: string;
  gsModule: string;
  people: GrantRow['people'];
  alerts: string[];
}

// AB#ST-003, criterion 2: the rows are the grants with the Carryover Available alert, in the order of the grants given.
// The Financial Summary lines are read only for those grants.
export function carryoverAlertRows(
  grants: readonly GrantRow[],
  alertsByGrant: ReadonlyMap<number, string[]>,
  linesOf: (grantId: number) => readonly PmsFinancialLine[],
  today: string,
  portfolioOf: Readonly<Record<number, string>> = {}
): CarryoverAlertRow[] {
  return grants
    .filter((g) => (alertsByGrant.get(g.id) ?? []).some(isCarryoverAlert))
    .map((g) => {
      // AB#ST-003, criterion 1 (BR-GEN-03): Remaining per active document number, summed over the grant.
      const lines = filterFinancialLines(linesOf(g.id), 'active');
      return {
        grantId: g.id,
        fain: g.fain,
        recipient: g.recipient,
        portfolio: portfolioOf[g.id] ?? '',
        region: g.region ?? '',
        grantProgram: g.grantProgram ?? '',
        programOffice: g.programOffice ?? '',
        projectPeriodStart: g.projectPeriodStart ?? '',
        projectPeriodEnd: g.projectPeriodEnd ?? '',
        daysUntilEnd: daysUntil(g.projectPeriodEnd, today),
        authorized: toCents(lines.reduce((sum, l) => sum + (Number.isFinite(l.authorized) ? l.authorized : 0), 0)),
        remaining: toCents(lines.reduce((sum, l) => sum + remainingAmount(l.authorized, l.disbursed, l.expired), 0)),
        status: g.status ?? '',
        gsModule: g.gsModule,
        people: g.people,
        alerts: [...(alertsByGrant.get(g.id) ?? [])],
      };
    });
}

// AB#ST-003, criterion 1: the Remaining Amount total in US dollars and as a percentage of the authorized total (whole number).
export interface CarryoverTotals {
  remaining: number;
  authorized: number;
  // null when the authorized total is not above 0 (the percentage is not defined).
  percent: number | null;
}

export function carryoverTotals(rows: readonly CarryoverAlertRow[]): CarryoverTotals {
  const remaining = toCents(rows.reduce((sum, r) => sum + r.remaining, 0));
  const authorized = toCents(rows.reduce((sum, r) => sum + r.authorized, 0));
  return { remaining, authorized, percent: authorized > 0 ? Math.round((remaining / authorized) * 100) : null };
}

// AB#ST-003, criterion 1 (FR-GEN-05): the tile count and the count that had the alert 30 days before (for the trend line).
export interface CarryoverTile {
  today: number;
  earlier: number;
}

// Assumption (as in grantMetricTiles): only the active alerts and their start days are stored, so a grant counts as it was
// 30 days ago when its Carryover Available alert had become active on or before that day.
export function carryoverTile(
  rows: readonly CarryoverAlertRow[],
  alertRows: readonly { grantId: number; alert: string; since: string }[],
  today: string
): CarryoverTile {
  const now = dayTime(today);
  const cutoff = now === null ? '' : new Date(now - TREND_DAYS_DEFAULT * DAY_MS).toISOString().slice(0, 10);
  const ids = new Set(rows.map((r) => r.grantId));
  const earlier = new Set(
    alertRows
      .filter((r) => ids.has(r.grantId) && isCarryoverAlert(r.alert) && r.since.slice(0, 10) !== '' && cutoff !== '' && r.since.slice(0, 10) <= cutoff)
      .map((r) => r.grantId)
  );
  return { today: rows.length, earlier: earlier.size };
}

// AB#P-10, criteria 2-3 (FR-GRID-01, FR-FLT-01): the Carryover filters, as shown on screen 15. Each filter box holds one value
// ('' is Any). The keyword search matches FAIN, Recipient and Status. The ALERT box holds the alert the rows must carry.
export interface CarryoverFilters {
  q: string;
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  recipient: string;
  gsModule: string;
  gms: string;
  gmo: string;
  po: string;
  pao: string;
  alert: string;
}

// The filter boxes of the report, with the query-string name of each.
export const CARRYOVER_FILTER_NAMES: readonly (keyof Omit<CarryoverFilters, 'q'>)[] = [
  'portfolio', 'region', 'grantProgram', 'programOffice', 'recipient', 'gsModule', 'gms', 'gmo', 'po', 'pao', 'alert',
];

// AB#P-10, criterion 3: the filter values from the query string. The ALERT box starts at Carryover Available when the
// query string has no alert value (the default of screen 15); the other boxes start at Any.
export function carryoverFiltersFrom(params: URLSearchParams): CarryoverFilters {
  const read = (name: string) => (params.get(name) ?? '').trim().slice(0, 200);
  const filters: CarryoverFilters = {
    q: (params.get('q') ?? '').trim().slice(0, 100),
    portfolio: read('portfolio'),
    region: read('region'),
    grantProgram: read('grantProgram'),
    programOffice: read('programOffice'),
    recipient: read('recipient'),
    gsModule: read('gsModule'),
    gms: read('gms'),
    gmo: read('gmo'),
    po: read('po'),
    pao: read('pao'),
    alert: params.has('alert') ? read('alert') : CARRYOVER_ALERT,
  };
  return filters;
}

const sameText = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

// AB#P-10, criterion 3: the rows that match every filter (filters combine with AND; '' matches every row).
export function filterCarryoverRows(rows: readonly CarryoverAlertRow[], f: CarryoverFilters): CarryoverAlertRow[] {
  const q = f.q.trim().toLowerCase();
  const pick = (value: string, actual: string) => value === '' || sameText(actual, value);
  const pickAny = (value: string, actual: readonly string[]) => value === '' || actual.some((a) => sameText(a, value));
  return rows.filter(
    (r) =>
      (q === '' ||
        r.fain.toLowerCase().includes(q) ||
        r.recipient.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q)) &&
      pick(f.portfolio, r.portfolio) &&
      pick(f.region, r.region) &&
      pick(f.grantProgram, r.grantProgram) &&
      pick(f.programOffice, r.programOffice) &&
      pick(f.recipient, r.recipient) &&
      pick(f.gsModule, r.gsModule) &&
      pickAny(f.gms, r.people.GMS) &&
      pickAny(f.gmo, r.people.GMO) &&
      pickAny(f.po, r.people.PO) &&
      pickAny(f.pao, r.people.PAO) &&
      pickAny(f.alert, r.alerts)
  );
}

// AB#P-10, criterion 3: the fixed value lists of the filter boxes (fixedValueLists.ts, the N-02 lists). A box given its list
// offers exactly those values, whether or not a Carryover row holds them.
export interface CarryoverFixedLists {
  portfolio?: readonly string[];
  region?: readonly string[];
  grantProgram?: readonly string[];
  programOffice?: readonly string[];
  gsModule?: readonly string[];
}

// AB#P-10, criterion 3: the choices of each filter box. The boxes with a fixed list (portfolio, region, grant program, program
// office, GMM/MGM) take that list. Recipient and the people boxes have no fixed list, so they take the distinct values of the
// rows (sorted). The ALERT box offers the Carryover alert only.
export function carryoverFilterOptions(
  rows: readonly CarryoverAlertRow[],
  fixed: CarryoverFixedLists = {}
): Record<string, string[]> {
  const values = (pick: (r: CarryoverAlertRow) => readonly string[]) => {
    const set = new Set<string>();
    for (const r of rows) for (const v of pick(r)) if (v.trim() !== '') set.add(v.trim());
    return [...set].sort((a, b) => a.localeCompare(b));
  };
  return {
    portfolio: fixed.portfolio ? [...fixed.portfolio] : values((r) => [r.portfolio]),
    region: fixed.region ? [...fixed.region] : values((r) => [r.region]),
    grantProgram: fixed.grantProgram ? [...fixed.grantProgram] : values((r) => [r.grantProgram]),
    programOffice: fixed.programOffice ? [...fixed.programOffice] : values((r) => [r.programOffice]),
    recipient: values((r) => [r.recipient]),
    gsModule: fixed.gsModule ? [...fixed.gsModule] : values((r) => [r.gsModule]),
    gms: values((r) => r.people.GMS),
    gmo: values((r) => r.people.GMO),
    po: values((r) => r.people.PO),
    pao: values((r) => r.people.PAO),
    alert: [CARRYOVER_ALERT],
  };
}

// AB#P-10, criterion 2 (FR-EXP-01): the Excel grid of the Carryover rows, in the order of the screen. Row 0 is the header.
export const CARRYOVER_EXPORT_HEADERS: readonly string[] = [
  'FAIN', 'Recipient', 'Project Period', 'Days Until Project Period End Date', 'Remaining Amount', 'Status', 'GMS', 'GMO', 'PO', 'PAO',
];
