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
// AB#P-10, criteria 2-3 (screen 18): the keyword search and the other filter boxes are optional here; an absent one is not applied.
export interface NccAlertFilters {
  alert: string[];
  substatus: string[];
  status: string[];
  q?: string;
  portfolio?: string[];
  region?: string[];
  grantProgram?: string[];
  programOffice?: string[];
  recipient?: string[];
  gsModule?: string[];
  gms?: string[];
  gmo?: string[];
  po?: string[];
  pao?: string[];
}

// One row of the grid.
export interface NccAlertRow {
  grantId: number;
  fain: string;
  recipient: string;
  // The filter values of the grant (AB#P-10, criterion 3).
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
        region: g.region ?? '',
        grantProgram: g.grantProgram ?? '',
        programOffice: g.programOffice ?? '',
        gsModule: g.gsModule ?? '',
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
// AB#P-10, criterion 2 (FR-GRID-01): the keyword matches the FAIN, Recipient, Application Number, Alerts, Substatus, Status and the
// GMS, GMO, PO and PAO names of the row (case-insensitive, partial).
export function nccKeywordMatch(r: NccAlertRow, keyword: string | undefined): boolean {
  const kw = (keyword ?? '').trim().toLowerCase();
  if (kw === '') return true;
  const values = [
    r.fain, r.recipient, r.applicationNumber, r.alerts.join(', '), r.substatus, r.status,
    ...r.people.GMS, ...r.people.GMO, ...r.people.PO, ...r.people.PAO,
  ];
  return values.some((v) => (v ?? '').toLowerCase().includes(kw));
}

export function filterNccAlertRows(rows: readonly NccAlertRow[], tab: NccAlertTab, filters: NccAlertFilters): NccAlertRow[] {
  const alert = wanted(filters.alert);
  const substatus = wanted(filters.substatus);
  const status = tab === 'all' ? wanted(filters.status) : [];
  const fieldIn = (field: string, want: readonly string[] | undefined) => {
    const w = wanted(want ?? []);
    return w.length === 0 || w.includes(norm(field));
  };
  const personIn = (names: readonly string[], want: readonly string[] | undefined) => {
    const w = wanted(want ?? []);
    return w.length === 0 || names.some((n) => w.includes(norm(n)));
  };
  return rows.filter(
    (r) =>
      (tab === 'all' || !r.completed) &&
      (alert.length === 0 || r.alerts.some((a) => alert.includes(norm(a)))) &&
      (substatus.length === 0 || substatus.includes(norm(r.substatus))) &&
      (status.length === 0 || status.includes(norm(r.status))) &&
      nccKeywordMatch(r, filters.q) &&
      fieldIn(r.portfolio, filters.portfolio) &&
      fieldIn(r.region, filters.region) &&
      fieldIn(r.grantProgram, filters.grantProgram) &&
      fieldIn(r.programOffice, filters.programOffice) &&
      fieldIn(r.recipient, filters.recipient) &&
      fieldIn(r.gsModule, filters.gsModule) &&
      personIn(r.people.GMS, filters.gms) &&
      personIn(r.people.GMO, filters.gmo) &&
      personIn(r.people.PO, filters.po) &&
      personIn(r.people.PAO, filters.pao)
  );
}

// AB#P-10, criterion 3 (screen 18): the choices of each NCC filter box. Portfolio, Region, Grant Program, Program Office and GMM/MGM take
// the N-02 fixed list when one is given; the others are the distinct values of the rows (sorted). ALERT and SUBSTATUS take their lists.
export function nccFilterOptions(
  rows: readonly NccAlertRow[],
  fixed: { portfolio?: readonly string[]; region?: readonly string[]; grantProgram?: readonly string[]; programOffice?: readonly string[]; gsModule?: readonly string[] } = {}
): Record<string, string[]> {
  const values = (pick: (r: NccAlertRow) => readonly string[]) => {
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
    alert: [...NCC_ALERT_TYPES],
    substatus: [...NCC_SUBSTATUSES],
  };
}

// AB#P-10, criterion 1 (FR-EXP-01): the Excel grid of the NCC rows, in the order of the screen. Row 0 is the header.
export const NCC_EXPORT_HEADERS: readonly string[] = [
  'Application Number', 'Alerts', 'FAIN', 'Recipient', 'Date Received', 'Days Since Received', 'Substatus', 'GMS', 'GMO', 'PO', 'PAO',
];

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
  const percent = total === 0 ? 0 : Math.round((count / total) * 1000) / 10;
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
