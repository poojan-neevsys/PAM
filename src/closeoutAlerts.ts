// AB#ST-004, FR-RPT-03 (BR-ALR-21 to 23): the Closeout Alerts report. The rows are the grants with a closeout alert.
import type { GrantRow } from './contactStore';
import { daysUntil } from './carryoverAlerts';
import { TREND_DAYS_DEFAULT } from './metricTrends';

const DAY_MS = 24 * 60 * 60 * 1000;

// AB#ST-004, criterion 2 (BR-ALR-21 to 23): the stored alert names of the report. Assumption: the repository names only
// "Closeout Ready" (the Home card); the other two names, and the order of the three rules, are assumed.
export const CLOSEOUT_READY_ALERT = 'Closeout Ready'; // BR-ALR-21
export const CLOSEOUT_PERIOD_ALERT = 'Closeout Period'; // BR-ALR-22
export const PAST_DUE_CLOSEOUT_ALERT = 'Past Due Closeout'; // BR-ALR-23

// AB#ST-004, criterion 1: the three tiles, in order, each counting the grants with its alert.
export const CLOSEOUT_TILES: { label: string; alert: string }[] = [
  { label: 'Grants with Ready Closeouts', alert: CLOSEOUT_READY_ALERT },
  { label: 'Closeout Periods', alert: CLOSEOUT_PERIOD_ALERT },
  { label: 'Past Due Closeouts', alert: PAST_DUE_CLOSEOUT_ALERT },
];

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();
const isCloseoutAlert = (alert: string): boolean => CLOSEOUT_TILES.some((t) => same(t.alert, alert));

// One row of the grid, as read from the grant and its active alerts.
export interface CloseoutAlertRow {
  grantId: number;
  fain: string;
  recipient: string;
  budgetPeriodStart: string;
  budgetPeriodEnd: string;
  projectPeriodStart: string;
  projectPeriodEnd: string;
  daysUntilEnd: number | null;
  status: string;
  people: GrantRow['people'];
  // The closeout alerts of the grant (the Alerts column).
  alerts: string[];
}

// AB#ST-004, criterion 2: the rows are the grants with at least one closeout alert, in the order of the grants given.
export function closeoutAlertRows(
  grants: readonly GrantRow[],
  alertsByGrant: ReadonlyMap<number, string[]>,
  today: string
): CloseoutAlertRow[] {
  const rows: CloseoutAlertRow[] = [];
  for (const g of grants) {
    const alerts = (alertsByGrant.get(g.id) ?? []).filter(isCloseoutAlert);
    if (alerts.length === 0) continue;
    rows.push({
      grantId: g.id,
      fain: g.fain,
      recipient: g.recipient,
      budgetPeriodStart: g.currentBudgetStart ?? '',
      budgetPeriodEnd: g.currentBudgetEnd ?? '',
      projectPeriodStart: g.projectPeriodStart ?? '',
      projectPeriodEnd: g.projectPeriodEnd ?? '',
      daysUntilEnd: daysUntil(g.projectPeriodEnd, today),
      status: g.status ?? '',
      people: g.people,
      alerts,
    });
  }
  return rows;
}

// AB#ST-004, criterion 1 (FR-GEN-05): the tile count and the count that had the alert 30 days before (for the trend line).
export interface CloseoutTile {
  label: string;
  today: number;
  earlier: number;
}

// Assumption (as in carryoverAlerts): only the active alerts and their start days are stored, so a grant counts as it was
// 30 days ago when its alert had become active on or before that day.
export function closeoutTiles(
  rows: readonly CloseoutAlertRow[],
  alertRows: readonly { grantId: number; alert: string; since: string }[],
  today: string
): CloseoutTile[] {
  const nowMs = Date.parse(`${today.slice(0, 10)}T00:00:00Z`);
  const cutoff = Number.isNaN(nowMs) ? '' : new Date(nowMs - TREND_DAYS_DEFAULT * DAY_MS).toISOString().slice(0, 10);
  return CLOSEOUT_TILES.map((t) => {
    const now = new Set(rows.filter((r) => r.alerts.some((a) => same(a, t.alert))).map((r) => r.grantId));
    const earlier = new Set(
      alertRows
        .filter((r) => now.has(r.grantId) && same(r.alert, t.alert) && r.since.slice(0, 10) !== '' && cutoff !== '' && r.since.slice(0, 10) <= cutoff)
        .map((r) => r.grantId)
    );
    return { label: t.label, today: now.size, earlier: earlier.size };
  });
}
