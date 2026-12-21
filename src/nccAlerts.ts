// AB#ST-007, FR-RPT-06: the NCC Alerts report. One row per Non-Competing Continuation (grant_ncc) of every grant.
import type { GrantRow, NonCompetingContinuationRecord } from './contactStore';
import { shownDaysSinceReceived } from './postAwardAmendments';

// AB#ST-007, criterion 1 (NCC Alert Breakdown): the alert names of the chart. Assumption: the stored alert names are these texts.
export const NCC_ALERT_TYPES: readonly string[] = ['90 Days Until Close', '30 Days Until Close', 'Past End Date'];

// AB#ST-007, criterion 1 (NCC In-Progress Status Breakdown): the substatus values of the in-progress chart and the Substatus filter.
export const NCC_SUBSTATUSES: readonly string[] = ['SUBMITTED', 'WORK IN PROGRESS', 'REVIEW IN PROGRESS'];

// Assumption: the status of a completed NCC is "Complete" (as in ncc.ts); an NCC with any other status is open.
const COMPLETE_STATUS = 'complete';

const norm = (v: string): string => v.trim().toLowerCase();
const wanted = (values: readonly string[]): string[] => values.map(norm).filter((v) => v !== '');

// AB#ST-007, criterion 1: Active is the default tab (NCCs not complete); All is every NCC.
export type NccAlertTab = 'active' | 'all';
export function parseNccAlertTab(raw: string | null | undefined): NccAlertTab {
  return raw === 'all' ? 'all' : 'active';
}

// AB#ST-007, criterion 3: the Status filter applies on the All tab only. Values inside one filter combine with OR.
export interface NccAlertFilters {
  alert: string[];
  substatus: string[];
  status: string[];
}

// One row of the grid.
export interface NccAlertRow {
  grantId: number;
  fain: string;
  recipient: string;
  people: GrantRow['people'];
  applicationNumber: string;
  alerts: string[];
  dateReceived: string;
  // AB#ST-031, criteria 2-3: null (blank) when the NCC is COMPLETE or its grant is CLOSED, or when no valid Date Received is recorded.
  daysSinceReceived: number | null;
  substatus: string;
  status: string;
  completed: boolean;
}

// AB#ST-007, criterion 2: the rows are the NCCs of every grant (an NCC does not close with its grant).
export function nccAlertRows(
  grants: readonly GrantRow[],
  nccsOf: (grantId: number) => readonly NonCompetingContinuationRecord[],
  today: Date
): NccAlertRow[] {
  const rows: NccAlertRow[] = [];
  for (const g of grants) {
    for (const n of nccsOf(g.id)) {
      const completed = norm(n.status) === COMPLETE_STATUS;
      rows.push({
        grantId: g.id,
        fain: g.fain,
        recipient: g.recipient,
        people: g.people,
        applicationNumber: n.applicationNumber,
        alerts: [...n.alerts],
        dateReceived: n.dateReceived,
        // AB#ST-031, criteria 2-3: blank for a COMPLETE NCC or one on a CLOSED grant.
        daysSinceReceived: shownDaysSinceReceived(n.dateReceived, today, completed, g.status),
        substatus: n.substatus,
        status: n.status,
        completed,
      });
    }
  }
  return rows;
}

// AB#ST-007, criteria 1-3: the rows of the tab that match the filters. The Active tab leaves out completed NCCs and ignores
// the Status filter; the Status filter applies on the All tab only.
export function filterNccAlertRows(rows: readonly NccAlertRow[], tab: NccAlertTab, filters: NccAlertFilters): NccAlertRow[] {
  const alert = wanted(filters.alert);
  const substatus = wanted(filters.substatus);
  const status = tab === 'all' ? wanted(filters.status) : [];
  return rows.filter(
    (r) =>
      (tab === 'all' || !r.completed) &&
      (alert.length === 0 || r.alerts.some((a) => alert.includes(norm(a)))) &&
      (substatus.length === 0 || substatus.includes(norm(r.substatus))) &&
      (status.length === 0 || status.includes(norm(r.status)))
  );
}

// AB#ST-007, criterion 1: the tile. Total Active NCCs counts the NCCs that are not complete; the percentage is
// the active NCCs as a share of all NCCs in the rows (the denominator), rounded to one decimal place.
export interface NccAlertTile {
  label: string;
  count: number;
  total: number;
  percent: number;
}

export function nccAlertTiles(rows: readonly NccAlertRow[]): NccAlertTile[] {
  const total = rows.length;
  const count = rows.filter((r) => !r.completed).length;
  // AB#PAM-14, U-04 G-RPT-08 (AC16): the share line is a whole-number percent (BR-MET-01).
  const percent = total === 0 ? 0 : Math.round((count / total) * 100);
  return [{ label: 'Total Active NCCs (%)', count, total, percent }];
}

// AB#ST-007, criterion 1 (NCC Alert Breakdown): the active NCCs with each alert.
export function nccAlertBreakdown(rows: readonly NccAlertRow[]): { label: string; value: number }[] {
  const active = rows.filter((r) => !r.completed);
  return NCC_ALERT_TYPES.map((label) => ({
    label,
    value: active.filter((r) => r.alerts.some((a) => norm(a) === norm(label))).length,
  }));
}

// AB#ST-007, criterion 1 (NCC In-Progress Status Breakdown): the active NCCs with each in-progress substatus.
export function nccSubstatusBreakdown(rows: readonly NccAlertRow[]): { label: string; value: number }[] {
  const active = rows.filter((r) => !r.completed);
  return NCC_SUBSTATUSES.map((label) => ({
    label,
    value: active.filter((r) => norm(r.substatus) === norm(label)).length,
  }));
}
