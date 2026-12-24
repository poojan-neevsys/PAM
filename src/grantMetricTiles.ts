// AB#ST-008, criteria 1-2 (FR-GRT-01, FR-GEN-05): the metric tiles of the Grants page.
import { SF425_REPORT_TILES } from './alertCatalogue';
import { ASSIGNMENT_ALERT_TYPES } from './assignmentAlerts';
import { TREND_DAYS_DEFAULT } from './metricTrends';

const DAY_MS = 24 * 60 * 60 * 1000;

// One active alert of one grant; `since` is the day it became active (yyyy-mm-dd), empty when unknown.
export interface GrantAlertRow {
  grantId: number;
  alert: string;
  since: string;
}

// AB#ST-008, criterion 1 (FR-GRT-01): the four alert tiles, in order. Each tile counts the grants with any alert of its family.
// Assumption: the alert names are those used by the Home alert cards (Home.tsx METRIC_CARDS); the Assignments names are assumed.
export const GRANT_ALERT_TILES: { key: string; label: string; alerts: readonly string[] }[] = [
  // AB#R-41, criterion 3: the same four assignment alerts as the Assignment Alerts report (ASSIGNMENT_ALERT_TYPES).
  { key: 'assignment', label: 'Grants with Assignment Alerts', alerts: ASSIGNMENT_ALERT_TYPES },
  { key: 'drawdown', label: 'Grants with Drawdown Alerts', alerts: ['No Drawdown 90 Days', 'No Drawdown 120 Days', 'No Drawdown 180+ Days'] },
  { key: 'sf425', label: 'Grants with SF-425 Alerts', alerts: SF425_REPORT_TILES.map((t) => t.alert) },
  { key: 'uei', label: 'Grants with UEI Alerts', alerts: ['UEI Exp 120 Days', 'UEI Expired'] },
];

// AB#ST-037, criterion 1 (BR-MET-03): the Drawdown and SF-425 counts exist at document-number and grant level; each tile says which.
// The counts in these tiles are grant counts (distinct grants with the alert).
export type CountLevel = 'grant' | 'document number';

export function countLevelLabel(level: CountLevel): string {
  return `Level: ${level === 'grant' ? 'Grant' : 'Document number'}`;
}

export interface GrantAlertTile {
  key: string;
  label: string;
  // Grants with an alert of the family now.
  today: number;
  // Grants with an alert of the family that had already become active 30 days ago (FR-GEN-05 trend); null when unknown (AB#R-49, AC2).
  earlier: number | null;
}

export interface GrantMetricTileData {
  // Total Active Grants: the Open, Pending and Reopened grants (AB#R-46, criterion 1; the ids come from the store's listActiveGrantIds),
  // independent of the grid filters.
  total: number;
  alerts: GrantAlertTile[];
}

// AB#ST-008, criterion 2 (FR-GEN-05): the 30-day trend of an alert tile. Assumption: only the active alerts and their start days
// are stored, so an alert counts as it was 30 days ago when it had become active on or before that day (alerts already cleared
// before now are not recoverable); an alert with no known start day counts only now.
// AB#R-49, criterion 3 (AC4): the Assignment tile counts every not-CLOSED grant (notClosedGrantIds), the same grants as the
// Assignment Alerts report's total; the other tiles and Total Active Grants use grantIds. notClosedGrantIds defaults to grantIds.
// AB#R-49, criterion 2 (AC2): an alert with no known start day makes the count of 30 days ago unknown (earlier null, no trend line).
export function grantMetricTiles(
  grantIds: readonly number[],
  alertRows: readonly GrantAlertRow[],
  now: Date = new Date(),
  notClosedGrantIds: readonly number[] = grantIds
): GrantMetricTileData {
  const ids = new Set(grantIds);
  const notClosed = new Set(notClosedGrantIds);
  const cutoffMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - TREND_DAYS_DEFAULT * DAY_MS;
  const cutoff = new Date(cutoffMs).toISOString().slice(0, 10);
  const alerts = GRANT_ALERT_TILES.map((t): GrantAlertTile => {
    const scope = t.key === 'assignment' ? notClosed : ids;
    const mine = alertRows.filter((r) => scope.has(r.grantId) && t.alerts.includes(r.alert));
    const today = new Set(mine.map((r) => r.grantId)).size;
    const unknown = mine.some((r) => r.since === '');
    const earlier = new Set(mine.filter((r) => r.since <= cutoff).map((r) => r.grantId)).size;
    return { key: t.key, label: t.label, today, earlier: unknown ? null : earlier };
  });
  return { total: ids.size, alerts };
}
