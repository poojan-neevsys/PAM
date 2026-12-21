import { AlertCharts } from './AlertCharts';
import { MultiFilterSelect } from './ContactsByGrant';
import { AlertBadges } from './PaymentRequestsQueue';
import { ReportFilterForm, ReportSortTh, reportSortFrom, sortReportRows } from './ReportGridControls';
import type { ReportControls } from './ReportGridControls';
import { REPORT_GRIDS } from './reportGrid';
import { orEmptyDash } from './emptyValue';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import type { Sf425AlertFilters, Sf425AlertRow, Sf425AlertsTab, Sf425AlertTiles, Sf425TrendSeries } from './sf425Alerts';

// AB#FIX-06, criterion 1: the two tabs, in order.
const TABS: { tab: Sf425AlertsTab; label: string }[] = [
  { tab: 'active', label: 'ACTIVE' },
  { tab: 'all', label: 'ALL' },
];

// AB#ST-032, FR-UI-17 (AC1): the filters of the grid in the order of the screen, in three rows. Row 1 starts with the Search box.
const FILTER_ROWS: { name: keyof Omit<Sf425AlertFilters, 'q'>; label: string }[][] = [
  [
    { name: 'portfolio', label: 'Portfolio' },
    { name: 'region', label: 'Region' },
    { name: 'grantProgram', label: 'Grant Program' },
    { name: 'programOffice', label: 'Program Office' },
  ],
  [
    { name: 'gsModule', label: 'GMM/MGM' },
    { name: 'frequency', label: 'Frequency' },
    { name: 'status', label: 'Status' },
    { name: 'gms', label: 'GMS' },
    { name: 'gmo', label: 'GMO' },
  ],
  [
    { name: 'po', label: 'PO' },
    { name: 'pao', label: 'PAO' },
    { name: 'alert', label: 'Alert' },
  ],
];

// AB#ST-032, AC1 (23-reports-sf425 spec): two columns, the "All SF-425s" card on the left and the alert summary on the right.
// AB#ST-032, FR-UI-17 (reference proportions): the right rail is about a quarter of the content width (about 464px at 1900px),
// and the left card takes the rest. The rail keeps a minimum width so it wraps below the card on narrow screens.
const LAYOUT_STYLE = { display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-start' } as const;
const MAIN_STYLE = { flex: '1 1 0', minWidth: 0 } as const;
const RAIL_STYLE = { flex: '0 1 25%', minWidth: 260 } as const;
// AB#ST-032, AC1: the first tile is full width; the four report tiles sit 2 by 2 below it.
const TILE_GRID_STYLE = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.5rem', listStyle: 'none', padding: 0 } as const;

const LINE_COLORS = ['#005FAA', '#C0392B', '#2E7D32', '#7B1FA2'];

// AB#PAM-14, G-RPT-10 (AC9): the value each sortable column sorts by (the text the column shows).
const SF425_SORT_VALUES: Record<string, (r: Sf425AlertRow) => string> = {
  documentNumber: (r) => String(r.documentNumber ?? ''),
  alerts: (r) => r.alerts.join(', '),
  fain: (r) => String(r.fain ?? ''),
  recipient: (r) => String(r.recipient ?? ''),
  reportingPeriod: (r) => String(r.reportingPeriod ?? ''),
  reportingFrequency: (r) => String(r.reportingFrequency ?? ''),
  reportStatus: (r) => String(r.reportStatus ?? ''),
  GMS: (r) => r.people.GMS.join(', '),
  GMO: (r) => r.people.GMO.join(', '),
  PO: (r) => r.people.PO.join(', '),
  PAO: (r) => r.people.PAO.join(', '),
};

export interface Sf425AlertsReportProps {
  rows: Sf425AlertRow[];
  tiles: Sf425AlertTiles;
  statusChart: { label: string; value: number }[];
  // The days of the trend window (yyyy-mm-dd) and one series per SF-425 alert over those days.
  trendDays: string[];
  trend: Sf425TrendSeries[];
  tab: Sf425AlertsTab;
  // The link of each tab (keeps the filters).
  tabHref: (tab: Sf425AlertsTab) => string;
  filters: Sf425AlertFilters;
  // The choices of each filter.
  options: Record<string, string[]>;
  paging: GridPaging;
  // The path the report is served on; the filter form submits to it.
  path: string;
  // AB#PAM-10: the shared grid controls (keyword, export, saved filters) of this request.
  controls: ReportControls;
}

// AB#PAM-12, criterion 1 (AC1, FR-RPT-07): the SF-425 review alert trend, one point per day of the last 30 days. The first, middle and
// last days are labelled. The values are also listed in a table (one row per day), so the figures can be read without the drawing.
function Sf425TrendChart({ days, series }: { days: string[]; series: Sf425TrendSeries[] }) {
  const width = 600;
  const height = 240;
  const pad = 40;
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const x = (i: number) => (days.length <= 1 ? width / 2 : pad + (i * (width - 2 * pad)) / (days.length - 1));
  const y = (v: number) => height - pad - (v / max) * (height - 2 * pad);
  const labelled = days.length <= 1 ? [0] : [...new Set([0, Math.floor((days.length - 1) / 2), days.length - 1])];
  return (
    <section className="sf425-alerts-trend card" aria-labelledby="sf425-trend-h">
      <h2 id="sf425-trend-h">SF-425 Review Alert Trend</h2>
      <svg role="img" aria-labelledby="sf425-trend-h" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {series.map((s, si) => (
          <polyline
            key={s.alert}
            fill="none"
            stroke={LINE_COLORS[si % LINE_COLORS.length]}
            strokeWidth={2}
            points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
          />
        ))}
        {labelled.map((i) => (
          <text key={days[i]} x={x(i)} y={height - 12} textAnchor="middle" fontSize={12}>
            {days[i]}
          </text>
        ))}
      </svg>
      <ul aria-label="SF-425 alert lines">
        {series.map((s, si) => (
          <li key={s.alert}>
            <span aria-hidden="true" style={{ color: LINE_COLORS[si % LINE_COLORS.length] }}>{'■'}</span>{' '}
            {s.alert}
          </li>
        ))}
      </ul>
      <table>
        <caption>SF-425 Review Alert Trend values</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            {series.map((s) => (
              <th key={s.alert} scope="col">{s.alert}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days.map((d, i) => (
            <tr key={d}>
              <th scope="row">{d}</th>
              {series.map((s) => (
                <td key={s.alert}>{String(s.values[i] ?? 0)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

// AB#FIX-06, FR-RPT-07 (criteria 1-3), AB#ST-032, FR-UI-17 (AC1): the SF-425s report. The "All SF-425s" card (tabs, three filter rows
// and the grid) is on the left; the alert tiles, the status donut and the delinquency trend are on the right. Read-only; the values
// are rendered as React text (escaped).
export function Sf425AlertsReport({
  rows, tiles, statusChart, trendDays, trend, tab, tabHref, filters, options, paging, path, controls,
}: Sf425AlertsReportProps) {
  // AB#PAM-14, G-RPT-10 (AC8, AC9): the grid sorts by Alerts, descending, unless the link names another column.
  const sortBase = controls.returnTo || path;
  const sort = reportSortFrom(sortBase, 'alerts', 'desc');
  const shown = sortReportRows(rows, sort, SF425_SORT_VALUES).slice(paging.win.start, paging.win.end);
  return (
    <main>
      <h1>SF-425s</h1>
      <div style={LAYOUT_STYLE}>
        <div style={MAIN_STYLE}>
          {/* AB#ST-032, AC1: the card "All SF-425s" with the grid tabs, the three filter rows and the grid. */}
          <section className="card" aria-labelledby="sf425-card-h">
            <h2 id="sf425-card-h">All SF-425s</h2>
            {/* AB#FIX-06, criterion 1: the grid tabs. */}
            <nav className="view-tabs" aria-label="SF-425 grid tabs">
              {TABS.map((t) => (
                <a
                  key={t.tab}
                  href={tabHref(t.tab)}
                  className={t.tab === tab ? 'active' : undefined}
                  aria-current={t.tab === tab ? 'page' : undefined}
                >
                  {t.label}
                </a>
              ))}
            </nav>
            {/* AB#FIX-06, criterion 3 / AB#ST-032, AC1: the Search box and the filters of the grid, in three rows. */}
            {/* AB#PAM-10, FR-GRID-01 / FR-EXP-01 / FR-FLT-01 to FR-FLT-04: the shared grid controls; the three filter rows are its boxes. */}
            <ReportFilterForm
              gridKey={REPORT_GRIDS.sf425.key}
              gridName={REPORT_GRIDS.sf425.name}
              path={path}
              hidden={{ tab }}
              clearHref={`${path}?tab=${tab}`}
              controls={controls}
            >
              <div className="filter-row" style={{ width: '100%' }}>
                {FILTER_ROWS[0].map((f) => (
                  <MultiFilterSelect
                    key={f.name}
                    name={f.name}
                    label={f.label}
                    selected={filters[f.name]}
                    options={options[f.name] ?? []}
                  />
                ))}
              </div>
              <div className="filter-row" style={{ width: '100%' }}>
                {FILTER_ROWS[1].map((f) => (
                  <MultiFilterSelect
                    key={f.name}
                    name={f.name}
                    label={f.label}
                    selected={filters[f.name]}
                    options={options[f.name] ?? []}
                  />
                ))}
              </div>
              <div className="filter-row" style={{ width: '100%' }}>
                {FILTER_ROWS[2].map((f) => (
                  <MultiFilterSelect
                    key={f.name}
                    name={f.name}
                    label={f.label}
                    selected={filters[f.name]}
                    options={options[f.name] ?? []}
                  />
                ))}
              </div>
            </ReportFilterForm>
            {/* AB#FIX-06, criterion 2: one row per SF-425 report with an SF-425 alert, with the listed columns. */}
            <table>
              <caption>{tab === 'all' ? 'All SF-425 reports with SF-425 alerts' : 'Active SF-425 reports with SF-425 alerts'}</caption>
              <thead>
                <tr>
                  <ReportSortTh label="Document Number" sortKey="documentNumber" sort={sort} base={sortBase} />
                  <ReportSortTh label="Alerts" sortKey="alerts" sort={sort} base={sortBase} />
                  <ReportSortTh label="FAIN" sortKey="fain" sort={sort} base={sortBase} />
                  <ReportSortTh label="Recipient" sortKey="recipient" sort={sort} base={sortBase} />
                  <ReportSortTh label="Reporting Period" sortKey="reportingPeriod" sort={sort} base={sortBase} />
                  <ReportSortTh label="Reporting Frequency" sortKey="reportingFrequency" sort={sort} base={sortBase} />
                  <ReportSortTh label="Report Status" sortKey="reportStatus" sort={sort} base={sortBase} />
                  <ReportSortTh label="GMS" sortKey="GMS" sort={sort} base={sortBase} />
                  <ReportSortTh label="GMO" sortKey="GMO" sort={sort} base={sortBase} />
                  <ReportSortTh label="PO" sortKey="PO" sort={sort} base={sortBase} />
                  <ReportSortTh label="PAO" sortKey="PAO" sort={sort} base={sortBase} />
                </tr>
              </thead>
              <tbody>
                {shown.map((r, i) => (
                  <tr key={`${r.grantId}-${r.documentNumber}-${paging.win.start + i}`}>
                    <td>{orEmptyDash(r.documentNumber)}</td>
                    {/* AB#PAM-14, G-RPT-04 (AC6, AC7): one BR-ALR-02 tag per alert, one per line. */}
                    <td><AlertBadges alerts={r.alerts} all /></td>
                    <td><ValueLink href={grantDetailHref(r.grantId)} value={r.fain} /></td>
                    <td><ValueLink href={recipientDetailHref(r.recipient)} value={r.recipient} /></td>
                    <td>{orEmptyDash(r.reportingPeriod)}</td>
                    <td>{orEmptyDash(r.reportingFrequency.toUpperCase())}</td>
                    <td>{orEmptyDash(r.reportStatus.toUpperCase())}</td>
                    <td>{orEmptyDash(r.people.GMS.join(', '))}</td>
                    <td>{orEmptyDash(r.people.GMO.join(', '))}</td>
                    <td>{orEmptyDash(r.people.PO.join(', '))}</td>
                    <td>{orEmptyDash(r.people.PAO.join(', '))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {/* MSG-07 / ST-009, criterion 1: a grid with no rows shows "No items available". */}
            {shown.length === 0 && <NoItemsMessage />}
            {/* AB#ST-013, FR-GRID-03: paging controls and the count of the rows. */}
            <Pager idPrefix="sf425-alerts" label="SF-425 Alerts pages" total={rows.length} {...paging} />
          </section>
        </div>
        {/* AB#ST-032, AC1: the right-side column: the alert tiles, the status donut and the delinquency trend chart. */}
        <aside style={RAIL_STYLE} aria-label="SF-425 alert summary">
          <section className="card" aria-labelledby="sf425-metrics-h">
            <h2 id="sf425-metrics-h">SF-425s Alerts</h2>
            <ul className="report-tiles" aria-label="SF-425 alert totals" style={{ listStyle: 'none', padding: 0 }}>
              <li>
                <span className="tile-label">Total Active Grants with SF-425 Alerts</span>{' '}
                <strong className="tile-count">{Number(tiles.grantsWithAlerts).toLocaleString('en-US')}</strong>{' '}
                <span className="tile-detail">{`${tiles.percent}% of Active Grants`}</span>
              </li>
            </ul>
            <ul className="report-tiles" aria-label="SF-425 alert counts" style={TILE_GRID_STYLE}>
              {tiles.reportTiles.map((t) => (
                <li key={t.tile}>
                  <span className="tile-label">{t.tile}</span>{' '}
                  <strong className="tile-count">{Number(t.count).toLocaleString('en-US')}</strong>
                </li>
              ))}
            </ul>
          </section>
          <AlertCharts title="SF-425 Status Breakdown" idPrefix="sf425-status" items={statusChart} />
          <Sf425TrendChart days={trendDays} series={trend} />
        </aside>
      </div>
    </main>
  );
}
