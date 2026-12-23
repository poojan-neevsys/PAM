// AB#FIX-06, FR-RPT-07 and BR-ALR-30 to BR-ALR-33: the SF-425 Alerts report. One row per SF-425 report (grant_ffr_report) that
// carries an SF-425 alert on its document number. Read-only. The reports come from ContactStore.listFfrReports (the same rows the
// Grant Detail SF-425 tab shows); the alerts come from the grant alerts (GMPA_ALERT) through the same store helpers.
import type { FfrReportView, GrantRow } from './contactStore';
import { SF425_REPORT_TILES, sf425ReportTileCounts } from './alertCatalogue';
import type { AlertMetricRange, AlertMetricRow } from './alertMetrics';
import { trendChartRange } from './metricTrends';

const norm = (v: string): string => v.trim().toLowerCase();

// AB#FIX-06, criterion 1 (FR-RPT-07): the SF-425 alert names the report counts, filters and charts (the four catalogue alerts).
export const SF425_ALERT_NAMES: readonly string[] = SF425_REPORT_TILES.map((t) => t.alert);

const isSf425Alert = (alert: string): boolean => SF425_ALERT_NAMES.some((n) => norm(n) === norm(alert));

// AB#PAM-15, G-RPT-58 (AC1): the Alert filter opens on the SF-425 Delinquent, Delinquent 14+ Days, Review and Review 14+ Days alerts
// when the request has no Alert parameter; an empty Alert value (the form's hidden field, or Clear) removes that default.
export const SF425_DEFAULT_ALERTS: readonly string[] = [
  'SF-425 Delinquent',
  'SF-425 Delinquent 14+ Days',
  'SF-425 Review',
  'SF-425 Review 14+ Days',
];

// AB#FIX-06, criterion 1 (FR-RPT-07), AB#R-41: the Active tab (default) lists the reports with an SF-425 alert on grants that are not
// CLOSED, submitted or not; the All tab lists every SF-425 report with an SF-425 alert.
export type Sf425AlertsTab = 'active' | 'all';
export function parseSf425AlertsTab(raw: string | null | undefined): Sf425AlertsTab {
  return raw === 'all' ? 'all' : 'active';
}

// One row of the grid.
export interface Sf425AlertRow {
  grantId: number;
  documentNumber: string;
  // The SF-425 alerts recorded on the report's document number.
  alerts: string[];
  fain: string;
  recipient: string;
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  gsModule: string;
  reportingPeriod: string;
  reportingFrequency: string;
  reportStatus: string;
  submitted: boolean;
  // True when the grant is CLOSED (its reports are left out of the Active tab).
  grantClosed: boolean;
  people: GrantRow['people'];
}

// AB#FIX-06, criterion 2 (BR-ALR-30): the rows are the SF-425 reports of every grant that carry an SF-425 alert. The grid's default
// sort is Alerts, descending (assumption: the alert names, sorted in reverse text order).
export function sf425AlertRows(
  grants: readonly GrantRow[],
  portfolioOf: Readonly<Record<number, string>>,
  reportsOf: (grantId: number) => readonly FfrReportView[]
): Sf425AlertRow[] {
  const rows: Sf425AlertRow[] = [];
  for (const g of grants) {
    for (const r of reportsOf(g.id)) {
      const alerts = r.alerts.filter(isSf425Alert);
      if (alerts.length === 0) continue;
      rows.push({
        grantId: g.id,
        documentNumber: r.documentNumber,
        alerts,
        fain: g.fain,
        recipient: g.recipient,
        portfolio: portfolioOf[g.id] ?? '',
        region: g.region,
        grantProgram: g.grantProgram,
        programOffice: g.programOffice,
        gsModule: g.gsModule,
        reportingPeriod: r.reportingPeriod,
        reportingFrequency: r.frequency,
        reportStatus: r.status,
        submitted: r.submitted,
        grantClosed: (g.status ?? '') === 'Closed',
        people: g.people,
      });
    }
  }
  return rows.sort((a, b) => b.alerts.join(', ').localeCompare(a.alerts.join(', ')));
}

// AB#FIX-06, criterion 3 (FR-RPT-07): the filters of the grid. Values inside one filter combine with OR; the filters combine with AND.
export interface Sf425AlertFilters {
  // Search text, matched in FAIN, Recipient and Document Number.
  q: string;
  alert: string[];
  portfolio: string[];
  region: string[];
  grantProgram: string[];
  programOffice: string[];
  gsModule: string[];
  frequency: string[];
  status: string[];
  gms: string[];
  gmo: string[];
  po: string[];
  pao: string[];
}

const wanted = (values: readonly string[]): string[] => values.map(norm).filter((v) => v !== '');
const within = (selected: string[], value: string): boolean => selected.length === 0 || selected.includes(norm(value));
const withinAny = (selected: string[], values: readonly string[]): boolean =>
  selected.length === 0 || values.some((v) => selected.includes(norm(v)));

// AB#FIX-06, criteria 1-3: the rows of the tab that match the filters.
export function filterSf425AlertRows(rows: readonly Sf425AlertRow[], tab: Sf425AlertsTab, f: Sf425AlertFilters): Sf425AlertRow[] {
  const q = norm(f.q);
  const alert = wanted(f.alert);
  const portfolio = wanted(f.portfolio);
  const region = wanted(f.region);
  const grantProgram = wanted(f.grantProgram);
  const programOffice = wanted(f.programOffice);
  const gsModule = wanted(f.gsModule);
  const frequency = wanted(f.frequency);
  const status = wanted(f.status);
  const gms = wanted(f.gms);
  const gmo = wanted(f.gmo);
  const po = wanted(f.po);
  const pao = wanted(f.pao);
  return rows.filter(
    (r) =>
      // AB#R-41, criterion 1 and 2: Active lists every report with an SF-425 alert on a grant that is not CLOSED, submitted or not.
      (tab === 'all' || !r.grantClosed) &&
      (q === '' || norm(r.fain).includes(q) || norm(r.recipient).includes(q) || norm(r.documentNumber).includes(q)) &&
      withinAny(alert, r.alerts) &&
      within(portfolio, r.portfolio) &&
      within(region, r.region) &&
      within(grantProgram, r.grantProgram) &&
      within(programOffice, r.programOffice) &&
      within(gsModule, r.gsModule) &&
      within(frequency, r.reportingFrequency) &&
      within(status, r.reportStatus) &&
      withinAny(gms, r.people.GMS) &&
      withinAny(gmo, r.people.GMO) &&
      withinAny(po, r.people.PO) &&
      withinAny(pao, r.people.PAO)
  );
}

// The choices of each filter, from the rows (the alert choices are the SF-425 alerts).
const distinctText = (values: readonly string[]): string[] =>
  [...new Set(values.map((v) => v.trim()).filter((v) => v !== ''))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

export function sf425FilterOptions(rows: readonly Sf425AlertRow[]): Record<string, string[]> {
  const values = (pick: (r: Sf425AlertRow) => string[]) => distinctText(rows.flatMap(pick));
  return {
    alert: [...SF425_ALERT_NAMES],
    portfolio: values((r) => [r.portfolio]),
    region: values((r) => [r.region]),
    grantProgram: values((r) => [r.grantProgram]),
    programOffice: values((r) => [r.programOffice]),
    gsModule: values((r) => [r.gsModule]),
    frequency: values((r) => [r.reportingFrequency]),
    status: values((r) => [r.reportStatus]),
    gms: values((r) => r.people.GMS),
    gmo: values((r) => r.people.GMO),
    po: values((r) => r.people.PO),
    pao: values((r) => r.people.PAO),
  };
}

// AB#FIX-06, criterion 1 (FR-RPT-07): the tiles. "Total Active Grants with SF-425 Alerts" counts the active (not CLOSED) grants that
// have an SF-425 alert, with its share of the active grants; the four report tiles count the active alerts of the same grants
// (sf425ReportTileCounts, BR-ALR-33).
export interface Sf425AlertTiles {
  grantsWithAlerts: number;
  activeGrants: number;
  // The share of the active grants, to one decimal place (0 when there are no active grants).
  percent: number;
  reportTiles: { tile: string; count: number }[];
}

export function sf425AlertTiles(
  grants: readonly { id: number; status?: string }[],
  activeAlerts: readonly { grantId: number; alert: string }[]
): Sf425AlertTiles {
  const activeIds = new Set(grants.filter((g) => (g.status ?? '') !== 'Closed').map((g) => g.id));
  const alertsOfActive = activeAlerts.filter((a) => activeIds.has(a.grantId) && isSf425Alert(a.alert));
  const grantsWithAlerts = new Set(alertsOfActive.map((a) => a.grantId)).size;
  const activeGrants = activeIds.size;
  // AB#PAM-14, U-04 G-RPT-08 (AC15): the share line is a whole-number percent (BR-MET-01).
  const percent = activeGrants === 0 ? 0 : Math.round((grantsWithAlerts / activeGrants) * 100);
  return {
    grantsWithAlerts,
    activeGrants,
    percent,
    reportTiles: sf425ReportTileCounts(alertsOfActive.map((a) => a.alert)),
  };
}

// AB#FIX-06, criterion 1 (SF-425 Status Breakdown): the reports in three groups, by their report status (the grid's Report
// Status column): Created, Certified, and Pending for every other status. The groups add up to the rows.
export function sf425StatusBreakdown(rows: readonly Sf425AlertRow[]): { label: string; value: number }[] {
  const created = rows.filter((r) => norm(r.reportStatus).includes('created')).length;
  const certified = rows.filter((r) => norm(r.reportStatus).includes('certif')).length;
  return [
    { label: 'Reports Created', value: created },
    { label: 'Reports Certified', value: certified },
    { label: 'Reports Pending', value: rows.length - created - certified },
  ];
}

// AB#PAM-15, G-RPT-61 (AC1, AC2): the SF-425 Delinquency Alert Trend, one series per SF-425 alert type (SF425_ALERT_NAMES), from the
// alert metrics snapshot. Each series has one count per trend date, in the same order as the dates.
export interface Sf425TrendSeries {
  alert: string;
  values: number[];
}

// The same day of the month, `months` months from a yyyy-mm-dd day (clamped to the last day of a shorter month).
function addMonthsTo(day: string, months: number): string {
  const [y, m, d] = day.split('-').map((p) => Number(p));
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, lastDay))).toISOString().slice(0, 10);
}

// AB#PAM-15, G-RPT-61 (AC2, U23, BR-MET-07 "3 months (reports)"): the three trend points (yyyy-mm-dd), the first day of each of the
// three months of the report window (the window of trendChartRange, ending with the month of `now`). Each point is labelled with its
// month, e.g. "Oct '26".
export function sf425TrendDates(now: Date = new Date()): string[] {
  const { start, months } = trendChartRange('report', now);
  return Array.from({ length: months }, (_, i) => addMonthsTo(start, i));
}

// AB#PAM-15, G-RPT-61 (AC2): the snapshot is read for the full three-month window, from its first day to today (UTC), so every
// intervening snapshot is available to the monthly trend. `days` holds the three monthly trend points.
export function sf425TrendRange(now: Date = new Date()): AlertMetricRange {
  const start = trendChartRange('report', now).start;
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString().slice(0, 10);
  return { start, end, days: sf425TrendDates(now) };
}

// AB#PAM-15, G-RPT-61 (AC1, AC2): the count of each SF-425 alert in each month of the trend, from the stored daily counts of the alert
// metrics snapshot. A month's count is the count on its latest snapshot day (the counts are point-in-time totals, so days are not
// added together). Rows of other alerts are ignored; a month with no snapshot shows 0.
export function sf425DelinquencyTrend(rows: readonly AlertMetricRow[], months: readonly string[]): Sf425TrendSeries[] {
  const monthKey = (day: string): string => day.slice(0, 7);
  const latestDay = new Map<string, string>();
  for (const r of rows) {
    const key = monthKey(r.date);
    const current = latestDay.get(key);
    if (current === undefined || r.date > current) latestDay.set(key, r.date);
  }
  return SF425_ALERT_NAMES.map((alert) => {
    const values = months.map((month) => {
      const day = latestDay.get(monthKey(month));
      if (day === undefined) return 0;
      let total = 0;
      for (const r of rows) {
        if (r.date === day && norm(r.subCategory) === norm(alert)) total += r.count;
      }
      return total;
    });
    return { alert, values };
  });
}
