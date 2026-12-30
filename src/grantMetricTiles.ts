// AB#ST-008, criteria 1-2 (FR-GRT-01, FR-GEN-05): the metric tiles of the Grants page.
import { SF425_REPORT_TILES } from './alertCatalogue';
import { ASSIGNMENT_ALERT_TYPES } from './assignmentAlerts';
import type { EarlierCount } from './metricTrends';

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
  // AB#R-53, criterion 1 (AC1): the four UEI alerts, each grant counted once.
  { key: 'uei', label: 'Grants with UEI Alerts', alerts: ['UEI Expired', 'UEI Exp 30 Days', 'UEI Exp 60 Days', 'UEI Exp 120 Days'] },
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
  // The earlier saved count (FR-GEN-05 trend); null when none was saved before today (AB#R-49, AC2; AB#R-77, criterion 5).
  earlier: number | null;
  // AB#R-77, criterion 2: the real age in days of the earlier count used (0 when there is none).
  earlierDays: number;
}

export interface GrantMetricTileData {
  // Total Active Grants: the Open, Pending and Reopened grants (AB#R-46, criterion 1; the ids come from the store's listActiveGrantIds),
  // independent of the grid filters.
  total: number;
  alerts: GrantAlertTile[];
}

// AB#R-49, criterion 2 (AC2, BR-MET-01) / AB#R-77, criterion 1: the trend of an alert tile compares with the earlier saved count, by
// tile key (savedTileCounts). A tile with no saved count before today has no trend (earlier null).
// AB#R-49, criterion 3 (AC4): the Assignment tile counts every not-CLOSED grant (notClosedGrantIds), the same grants as the
// Assignment Alerts report's total; the other tiles and Total Active Grants use grantIds. notClosedGrantIds defaults to grantIds.
export function grantMetricTiles(
  grantIds: readonly number[],
  alertRows: readonly GrantAlertRow[],
  saved: ReadonlyMap<string, EarlierCount> = new Map(),
  notClosedGrantIds: readonly number[] = grantIds
): GrantMetricTileData {
  const ids = new Set(grantIds);
  const notClosed = new Set(notClosedGrantIds);
  const alerts = GRANT_ALERT_TILES.map((t): GrantAlertTile => {
    const scope = t.key === 'assignment' ? notClosed : ids;
    const today = new Set(alertRows.filter((r) => scope.has(r.grantId) && t.alerts.includes(r.alert)).map((r) => r.grantId)).size;
    const earlier = saved.get(t.key);
    return { key: t.key, label: t.label, today, earlier: earlier?.count ?? null, earlierDays: earlier?.days ?? 0 };
  });
  return { total: ids.size, alerts };
}
