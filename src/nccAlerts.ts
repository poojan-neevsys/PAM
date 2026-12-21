// AB#ST-007, FR-RPT-06: the NCC Alerts report. One row per Non-Competing Continuation (grant_ncc) of every grant.
import type { GrantRow, NonCompetingContinuationRecord } from './contactStore';
import { shownDaysSinceReceived } from './postAwardAmendments';

// AB#ST-007, criterion 1 (NCC Alert Breakdown): the alert names of the chart. Assumption: the stored alert names are these texts.
// AB#PAM-14, G-RPT-39 (AC5): the NCC alert names, the same as the alert catalogue and the grid tags.
export const NCC_ALERT_TYPES: readonly string[] = ['NCC 90 Days Until Close', 'NCC 30 Days Until Close', 'NCC Past End Date'];

// AB#PAM-14, G-RPT-38 (AC4, BR-ALR-01): the Alert filter opens on the NCC alerts when the request has no Alert parameter.
export const NCC_DEFAULT_ALERTS: readonly string[] = ['NCC Past End Date', 'NCC 30 Days Until Close', 'NCC 90 Days Until Close'];

// AB#ST-007, criterion 1 (NCC In-Progress Status Breakdown): the substatus values of the in-progress chart and the Substatus filter.
export const NCC_SUBSTATUSES: readonly string[] = ['SUBMITTED', 'WORK IN PROGRESS', 'REVIEW IN PROGRESS'];

// Assumption: the status of a completed NCC is "Complete" (as in ncc.ts); an NCC with any other status is open.
const COMPLETE_STATUS = 'complete';

const norm = (v: string): string => v.trim().toLowerCase();
const wanted = (values: readonly string[]): string[] => values.map(norm).filter((v) => v !== '');

// AB#PAM-14, G-RPT-39 (AC5): stored NCC alerts may carry the unprefixed names; they are shown and matched as the prefixed names.
const LEGACY_NCC_ALERT_NAMES: ReadonlyMap<string, string> = new Map([
  ['90 days until close', 'NCC 90 Days Until Close'],
  ['30 days until close', 'NCC 30 Days Until Close'],
  ['past end date', 'NCC Past End Date'],
]);
export function nccAlertName(raw: string): string {
  return LEGACY_NCC_ALERT_NAMES.get(norm(raw)) ?? raw;
}

// AB#ST-007, criterion 1: Active is the default tab (NCCs not complete); All is every NCC.
export type NccAlertTab = 'active' | 'all';
export function parseNccAlertTab(raw: string | null | undefined): NccAlertTab {
  return raw === 'all' ? 'all' : 'active';
}

// AB#PAM-14, G-RPT-37 (AC1-AC3): the filter boxes of the grid. Values inside one filter combine with OR; the filters combine with AND.
export interface NccAlertFilters {
  portfolio: string[];
  region: string[];
  grantProgram: string[];
  programOffice: string[];
  recipient: string[];
  gsModule: string[];
  substatus: string[];
  gms: string[];
  gmo: string[];
  po: string[];
  pao: string[];
  alert: string[];
}

// One row of the grid.
export interface NccAlertRow {
  grantId: number;
  fain: string;
  recipient: string;
  // AB#PAM-14, G-RPT-37: the grant's portfolio, region, grant program, program office and GMM/MGM (filter values).
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  gsModule: string;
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
// AB#PAM-14, G-RPT-37: the portfolio of each grant, by grant id (the grant row does not carry it).
export function nccAlertRows(
  grants: readonly GrantRow[],
  nccsOf: (grantId: number) => readonly NonCompetingContinuationRecord[],
  today: Date,
  portfolioOf: Readonly<Record<number, string>> = {}
): NccAlertRow[] {
  const rows: NccAlertRow[] = [];
  for (const g of grants) {
    for (const n of nccsOf(g.id)) {
      const completed = norm(n.status) === COMPLETE_STATUS;
      rows.push({
        grantId: g.id,
        fain: g.fain,
        recipient: g.recipient,
        portfolio: portfolioOf[g.id] ?? '',
        region: g.region,
        grantProgram: g.grantProgram,
        programOffice: g.programOffice,
        gsModule: g.gsModule,
        people: g.people,
        applicationNumber: n.applicationNumber,
        // AB#PAM-14, G-RPT-39 (AC5): the alert names as the catalogue spells them.
        alerts: n.alerts.map(nccAlertName),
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

// AB#ST-007, criteria 1-3: the rows of the tab that match the filters. The Active tab leaves out completed NCCs.
// AB#PAM-14, G-RPT-37 (AC3): every filter box narrows the rows (none picked keeps all).
export function filterNccAlertRows(rows: readonly NccAlertRow[], tab: NccAlertTab, filters: NccAlertFilters): NccAlertRow[] {
  // AB#PAM-14, G-RPT-39 (AC3, AC5): the picked alerts match the rows under the same names.
  const alert = wanted(filters.alert.map(nccAlertName));
  const substatus = wanted(filters.substatus);
  // A field filter keeps the rows whose field is one of the picked values (none picked keeps all).
  const fieldIn = (field: string, want: string[]) => want.length === 0 || want.includes(norm(field));
  const personIn = (names: readonly string[], want: string[]) => want.length === 0 || names.some((n) => want.includes(norm(n)));
  const portfolio = wanted(filters.portfolio);
  const region = wanted(filters.region);
  const grantProgram = wanted(filters.grantProgram);
  const programOffice = wanted(filters.programOffice);
  const recipient = wanted(filters.recipient);
  const gsModule = wanted(filters.gsModule);
  const gms = wanted(filters.gms);
  const gmo = wanted(filters.gmo);
  const po = wanted(filters.po);
  const pao = wanted(filters.pao);
  return rows.filter(
    (r) =>
      (tab === 'all' || !r.completed) &&
      (alert.length === 0 || r.alerts.some((a) => alert.includes(norm(a)))) &&
      (substatus.length === 0 || substatus.includes(norm(r.substatus))) &&
      fieldIn(r.portfolio, portfolio) &&
      fieldIn(r.region, region) &&
      fieldIn(r.grantProgram, grantProgram) &&
      fieldIn(r.programOffice, programOffice) &&
      fieldIn(r.recipient, recipient) &&
      fieldIn(r.gsModule, gsModule) &&
      personIn(r.people.GMS, gms) &&
      personIn(r.people.GMO, gmo) &&
      personIn(r.people.PO, po) &&
      personIn(r.people.PAO, pao)
  );
}

// AB#ST-007, criterion 1: the tile. Total Active NCCs counts the NCCs that are not complete.
// AB#PAM-14, G-RPT-42 (AC8): the share line is "N% of all Active Grants": the distinct grants with an active NCC, as a percent (one
// decimal place) of the active (not CLOSED) grants. Assumption: the share counts grants, as the PAA tile does.
export interface NccAlertTile {
  label: string;
  count: number;
  share: string;
}

export function nccAlertTiles(rows: readonly NccAlertRow[], activeGrantTotal: number): NccAlertTile[] {
  const activeRows = rows.filter((r) => !r.completed);
  const grantsWithActive = new Set(activeRows.map((r) => r.grantId)).size;
  // AB#PAM-14, G-RPT-42 (AC8): the share keeps one decimal place (for example 33.3%); whole percents are not shown.
  const share = activeGrantTotal > 0 ? Math.round((grantsWithActive / activeGrantTotal) * 1000) / 10 : 0;
  return [{ label: 'Total Active NCCs', count: activeRows.length, share: `${share}% of all Active Grants` }];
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
