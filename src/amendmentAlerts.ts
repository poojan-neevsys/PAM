// AB#ST-006, FR-RPT-05: the Amendments (PAA) Alerts report. One row per Post-Award Amendment (grant_paa) of every grant.
import type { GrantRow, PostAwardAmendmentRecord } from './contactStore';
import { daysSinceReceived, shownDaysSinceReceived } from './postAwardAmendments';

// AB#ST-006, criterion 1 (PAA Alert Breakdown): the alert names of the chart. Assumption: the stored alert names are these texts.
// AB#PAM-14, G-RPT-21 (AC2): the PAA alert names, the same as the alert catalogue and the grid tags.
export const PAA_ALERT_TYPES: readonly string[] = ['PAA Past End Date', 'PAA Active 45+ Days', 'PAA Active 1+ Year'];

// AB#ST-006, criterion 1 (PAA In-Progress Status Breakdown): the substatus values of the in-progress chart and the Substatus filter.
export const PAA_SUBSTATUSES: readonly string[] = [
  'SUBMITTED (POST AWARD)',
  'RECEIVED (POST AWARD PAPER SUBMISSION)',
  'WORK IN PROGRESS (POST AWARD)',
  'REVIEW IN PROGRESS (POST AWARD)',
  '(AMENDMENT) APPROVED (PROCESSING)',
];

// AB#ST-006, criterion 3: the Substatus filter of the Active tab starts with Submitted (Post Award).
export const PAA_DEFAULT_SUBSTATUS = 'SUBMITTED (POST AWARD)';

// AB#PAM-14, G-RPT-18 (AC7, BR-ALR-01): the Alert filter opens on the PAA alerts, in the BR-ALR-01 order (catalogue names).
export const PAA_DEFAULT_ALERTS: readonly string[] = ['PAA Past End Date', 'PAA Active 1+ Year', 'PAA Active 45+ Days'];

// Assumption: the status of a completed amendment is "Complete" (the story's COMPLETE); "Completed" is read the same way.
const COMPLETE_STATUSES: readonly string[] = ['complete', 'completed'];
// AB#ST-006, criterion 1: the look-back of "Completed in the Last 30 Days", in days.
const RECENT_COMPLETED_DAYS = 30;

const norm = (v: string): string => v.trim().toLowerCase();
const wanted = (values: readonly string[]): string[] => values.map(norm).filter((v) => v !== '');

// AB#ST-006, criterion 3: Active is the default tab (amendments not COMPLETE); All is every amendment.
export type AmendmentTab = 'active' | 'all';
export function parseAmendmentTab(raw: string | null | undefined): AmendmentTab {
  return raw === 'all' ? 'all' : 'active';
}

// AB#ST-006, criterion 2 (filters): PAA Type, Substatus, Status (All tab only) and Alert. Values inside one filter combine with OR.
// AB#PAM-14, G-RPT-17 (AC4-AC6): the grant filters (Portfolio, Region, Grant Program, Program Office, Recipient, GMM/MGM) and the
// people filters (GMS, GMO, PO, PAO) also narrow the rows; the filters combine with AND.
export interface AmendmentAlertFilters {
  portfolio: string[];
  region: string[];
  grantProgram: string[];
  programOffice: string[];
  recipient: string[];
  gsModule: string[];
  paaType: string[];
  substatus: string[];
  gms: string[];
  gmo: string[];
  po: string[];
  pao: string[];
  status: string[];
  alert: string[];
}

// One row of the grid.
export interface AmendmentAlertRow {
  grantId: number;
  fain: string;
  recipient: string;
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  gsModule: string;
  people: GrantRow['people'];
  applicationNumber: string;
  alerts: string[];
  paaType: string;
  dateReceived: string;
  // AB#ST-031, criteria 2-3: null (blank) when the amendment is COMPLETE or its grant is CLOSED, or when no valid Date Received is recorded.
  daysSinceReceived: number | null;
  // The days since Date Received whatever the status (used by the Completed in the Last 30 Days tile).
  receivedDays?: number | null;
  substatus: string;
  status: string;
  completed: boolean;
}

// AB#ST-006, criterion 4: the rows are the amendments of every grant (an amendment does not close with its grant).
export function amendmentAlertRows(
  grants: readonly GrantRow[],
  amendmentsOf: (grantId: number) => readonly PostAwardAmendmentRecord[],
  today: Date,
  // AB#PAM-14, G-RPT-17: the portfolio of each grant, by grant id (the grant row does not carry it).
  portfolioOf: Readonly<Record<number, string>> = {}
): AmendmentAlertRow[] {
  const rows: AmendmentAlertRow[] = [];
  for (const g of grants) {
    for (const p of amendmentsOf(g.id)) {
      const completed = COMPLETE_STATUSES.includes(norm(p.status));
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
        applicationNumber: p.applicationNumber,
        alerts: [...p.alerts],
        paaType: p.paaType,
        dateReceived: p.dateReceived,
        // AB#ST-031, criteria 2-3: blank for a COMPLETE amendment or one on a CLOSED grant.
        daysSinceReceived: shownDaysSinceReceived(p.dateReceived, today, completed, g.status),
        receivedDays: daysSinceReceived(p.dateReceived, today),
        substatus: p.substatus,
        status: p.status,
        completed,
      });
    }
  }
  return rows;
}

// AB#ST-006, criteria 2-4: the rows of the tab that match the filters. The Active tab leaves out completed amendments and
// ignores the Status filter; the Status filter applies on the All tab only.
export function filterAmendmentRows(
  rows: readonly AmendmentAlertRow[],
  tab: AmendmentTab,
  filters: AmendmentAlertFilters
): AmendmentAlertRow[] {
  const paaType = wanted(filters.paaType);
  const substatus = wanted(filters.substatus);
  const status = tab === 'all' ? wanted(filters.status) : [];
  const alert = wanted(filters.alert);
  // AB#PAM-14, G-RPT-17 (AC6): a field filter keeps the rows whose field is one of the picked values (none picked keeps all).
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
      (paaType.length === 0 || paaType.includes(norm(r.paaType))) &&
      (substatus.length === 0 || substatus.includes(norm(r.substatus))) &&
      (status.length === 0 || status.includes(norm(r.status))) &&
      (alert.length === 0 || r.alerts.some((a) => alert.includes(norm(a)))) &&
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

// AB#ST-006, criterion 1: the two tiles. Total Active Amendments counts the amendments not COMPLETE; Completed in the Last 30 Days
// counts the completed amendments whose Date Received is within the last 30 days (no completion date is stored).
export interface AmendmentTile {
  label: string;
  count: number;
  // AB#PAM-14, G-RPT-25 (AC6): the share line under the count (only the first tile has one).
  share?: string;
}

// AB#PAM-14, G-RPT-25 (AC6): the share of the active grants that have an active amendment. Assumption: the share counts the distinct
// grants with an active amendment, over the active (not CLOSED) grants.
export function amendmentTiles(rows: readonly AmendmentAlertRow[], activeGrantTotal: number): AmendmentTile[] {
  const activeRows = rows.filter((r) => !r.completed);
  const active = activeRows.length;
  const grantsWithActive = new Set(activeRows.map((r) => r.grantId)).size;
  const share = activeGrantTotal > 0 ? Math.round((grantsWithActive / activeGrantTotal) * 100) : 0;
  const recent = rows.filter((r) => {
    const days = r.receivedDays !== undefined ? r.receivedDays : r.daysSinceReceived;
    return r.completed && days !== null && days >= 0 && days <= RECENT_COMPLETED_DAYS;
  }).length;
  return [
    { label: 'Total Active Amendments (PAA)', count: active, share: `${share}% of all Active Grants` },
    { label: 'Completed in the Last 30 Days', count: recent },
  ];
}

// AB#ST-006, criterion 1 (PAA Alert Breakdown): the active amendments with each alert.
export function paaAlertBreakdown(rows: readonly AmendmentAlertRow[]): { label: string; value: number }[] {
  const active = rows.filter((r) => !r.completed);
  return PAA_ALERT_TYPES.map((label) => ({
    label,
    value: active.filter((r) => r.alerts.some((a) => norm(a) === norm(label))).length,
  }));
}

// AB#ST-006, criterion 1 (PAA In-Progress Status Breakdown): the active amendments with each in-progress substatus.
export function paaSubstatusBreakdown(rows: readonly AmendmentAlertRow[]): { label: string; value: number }[] {
  const active = rows.filter((r) => !r.completed);
  return PAA_SUBSTATUSES.map((label) => ({
    label,
    value: active.filter((r) => norm(r.substatus) === norm(label)).length,
  }));
}
