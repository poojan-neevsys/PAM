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
  people: GrantRow['people'];
  alerts: string[];
}

// AB#ST-003, criterion 2: the rows are the grants with the Carryover Available alert, in the order of the grants given.
export function carryoverAlertRows(
  grants: readonly GrantRow[],
  alertsByGrant: ReadonlyMap<number, string[]>,
  linesOf: (grantId: number) => readonly PmsFinancialLine[],
  today: string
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
