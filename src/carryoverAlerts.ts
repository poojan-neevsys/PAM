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
  projectPeriodStart: string;
  projectPeriodEnd: string;
  daysUntilEnd: number | null;
  // Authorized and Remaining Amount of the grant's active document numbers (US dollars).
  authorized: number;
  remaining: number;
  status: string;
  gsModule: string;
  // AB#PAM-10, FR-FLT-01: the grant's Portfolio, Region, Grant Program and Program Office (the filter boxes of the grid).
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  people: GrantRow['people'];
  alerts: string[];
}

// AB#ST-003, criterion 2: the rows are the grants with the Carryover Available alert, in the order of the grants given.
// AB#PAM-10, FR-FLT-01: portfolios are the grant's Portfolio by grant id (grantPortfolios), blank when not given.
export function carryoverAlertRows(
  grants: readonly GrantRow[],
  alertsByGrant: ReadonlyMap<number, string[]>,
  linesOf: (grantId: number) => readonly PmsFinancialLine[],
  today: string,
  portfolios: Readonly<Record<number, string>> = {}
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
        projectPeriodStart: g.projectPeriodStart ?? '',
        projectPeriodEnd: g.projectPeriodEnd ?? '',
        daysUntilEnd: daysUntil(g.projectPeriodEnd, today),
        authorized: toCents(lines.reduce((sum, l) => sum + (Number.isFinite(l.authorized) ? l.authorized : 0), 0)),
        remaining: toCents(lines.reduce((sum, l) => sum + remainingAmount(l.authorized, l.disbursed, l.expired), 0)),
        status: g.status ?? '',
        gsModule: g.gsModule,
        portfolio: portfolios[g.id] ?? '',
        region: g.region ?? '',
        grantProgram: g.grantProgram ?? '',
        programOffice: g.programOffice ?? '',
        people: g.people,
        alerts: [...(alertsByGrant.get(g.id) ?? [])],
      };
    });
}

// AB#ST-024, criterion 1 / AB#PAM-10, FR-FLT-01: the filter boxes of the Carryover grid, in the order of the spec. The key is the
// row field the box filters; the label is the box's text; the request name is carryover-filter-<label slug> (see carryoverFilterName).
export const CARRYOVER_FILTER_FIELDS = [
  { key: 'portfolio', label: 'Portfolio' },
  { key: 'region', label: 'Region' },
  { key: 'grantProgram', label: 'Grant Program' },
  { key: 'programOffice', label: 'Program Office' },
  { key: 'recipient', label: 'Recipient' },
  { key: 'gsModule', label: 'GMM/MGM' },
  { key: 'gms', label: 'GMS' },
  { key: 'gmo', label: 'GMO' },
  { key: 'po', label: 'PO' },
  { key: 'pao', label: 'PAO' },
  { key: 'alert', label: 'Alert' },
] as const;

export type CarryoverFilterKey = (typeof CARRYOVER_FILTER_FIELDS)[number]['key'];

// The selected value of each filter box (a blank or missing value is Any).
export type CarryoverFilters = Partial<Record<CarryoverFilterKey, string>>;

// The request name of a filter box (the form's select name, also used by the screen).
export const carryoverFilterName = (label: string): string => `carryover-filter-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

// AB#PAM-10, FR-FLT-02: the selected filter values of a Carryover request (trimmed, capped at 100 characters, blanks dropped).
export function carryoverFiltersFrom(p: URLSearchParams): CarryoverFilters {
  const out: CarryoverFilters = {};
  for (const f of CARRYOVER_FILTER_FIELDS) {
    const v = (p.get(carryoverFilterName(f.label)) ?? '').slice(0, 100).trim();
    if (v !== '') out[f.key] = v;
  }
  return out;
}

// AB#ST-024, criterion 1 / AB#PAM-10, FR-FLT-01 (AC2, AC3): the rows that match every selected filter box. A box matches when one of
// the row's values for it equals the selected value (case-insensitive); the people boxes match the names of that role.
export function filterCarryoverRows(rows: readonly CarryoverAlertRow[], filters: CarryoverFilters): CarryoverAlertRow[] {
  const wanted = (Object.entries(filters) as [CarryoverFilterKey, string | undefined][])
    .map(([key, value]): [CarryoverFilterKey, string] => [key, (value ?? '').trim().toLowerCase()])
    .filter(([, value]) => value !== '');
  if (wanted.length === 0) return [...rows];
  const valuesOf = (r: CarryoverAlertRow, key: CarryoverFilterKey): string[] => {
    switch (key) {
      case 'portfolio': return [r.portfolio];
      case 'region': return [r.region];
      case 'grantProgram': return [r.grantProgram];
      case 'programOffice': return [r.programOffice];
      case 'recipient': return [r.recipient];
      case 'gsModule': return [r.gsModule];
      case 'gms': return r.people.GMS;
      case 'gmo': return r.people.GMO;
      case 'po': return r.people.PO;
      case 'pao': return r.people.PAO;
      case 'alert': return r.alerts;
    }
  };
  return rows.filter((r) =>
    wanted.every(([key, value]) => valuesOf(r, key).some((v) => v.trim().toLowerCase() === value))
  );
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
