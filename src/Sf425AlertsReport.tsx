import type { ReactNode } from 'react';
import { AlertCharts } from './AlertCharts';
import { MultiFilterSelect } from './ContactsByGrant';
import { AlertBadges } from './PaymentRequestsQueue';
import { ReportFilterForm, ReportSortTh, reportSortFrom, sortReportRows } from './ReportGridControls';
import type { ReportControls } from './ReportGridControls';
import { REPORT_GRIDS } from './reportGrid';
import { orEmptyDash } from './emptyValue';
import { formatDisplayDate } from './displayFormat';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import { trendMonthLabel } from './recipientAlerts';
import { chartColor } from './chartPalette';
import type { Sf425AlertFilters, Sf425AlertRow, Sf425AlertsTab, Sf425AlertTiles, Sf425TrendSeries } from './sf425Alerts';

// AB#FIX-06, criterion 1: the two tabs, in order.
const TABS: { tab: Sf425AlertsTab; label: string }[] = [
  { tab: 'active', label: 'ACTIVE' },
  { tab: 'all', label: 'ALL' },
];

// G-RPT-57: the filters of the grid, three cells per row. Row 1 starts with the Search box.
const FILTER_ROWS: string[][] = [
  ['portfolio', 'region'],
  ['grantProgram', 'programOffice', 'gsModule'],
  ['frequency', 'status', 'gms'],
  ['gmo', 'po', 'pao'],
  ['alert'],
];
const FILTER_LABELS: Record<keyof Omit<Sf425AlertFilters, 'q'>, string> = {
  portfolio: 'Portfolio', region: 'Region', grantProgram: 'Grant Program', programOffice: 'Program Office', gsModule: 'GMM/MGM',
  frequency: 'Frequency', status: 'Status', gms: 'GMS', gmo: 'GMO', po: 'PO', pao: 'PAO', alert: 'Alert',
};

// AB#ST-032, AC1 (23-reports-sf425 spec): two columns, the "All SF-425s" card on the left and the alert summary on the right.
// AB#ST-032, FR-UI-17 (reference proportions): the right rail is about a quarter of the content width (about 464px at 1900px),
// and the left card takes the rest. The rail keeps a minimum width so it wraps below the card on narrow screens.
// AB#PAM-15, G-RPT-60 (AC3): the left card is about 73% and the right stack about 26% (the Appian "Two columns" layout).
const LAYOUT_STYLE = { display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-start' } as const;
const MAIN_STYLE = { flex: '0 1 73%', minWidth: 0 } as const;
const RAIL_STYLE = { flex: '0 1 26%', minWidth: 260 } as const;
// AB#ST-032, AC1: the first tile is full width; the four report tiles sit 2 by 2 below it.
const TILE_GRID_STYLE = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.5rem', listStyle: 'none', padding: 0 } as const;

// AB#PAM-15, G-RPT-59 (AC2): right-aligned, uppercase, wrapping text for the Report Status cell.
const REPORT_STATUS_CELL_STYLE = { textAlign: 'right', textTransform: 'uppercase', whiteSpace: 'normal' } as const;

// AB#PAM-15, G-RPT-61 (AC1): the trend card uses the same styles as the UEI Alerts Trend card (AB#PAM-14, G-RPT-55 and G-RPT-56).
const TREND_SUMMARY_STYLE = { display: 'block', listStyle: 'none', cursor: 'pointer' } as const;
const TREND_TITLE_STYLE = {
  marginTop: 0, paddingBottom: '0.25rem', borderBottom: '1px solid #d9d9d9', fontSize: '1rem', marginBottom: 0,
} as const;
const TREND_DOWNLOAD_STYLE = {
  position: 'absolute', top: 0, right: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28,
  boxSizing: 'border-box', border: '1px solid #D4D4D4', background: '#FFFFFF', color: '#264A64', cursor: 'pointer', padding: 0,
} as const;
const LEGEND_STYLE = { listStyle: 'none', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0.25rem 1rem', margin: '0.5rem 0 0', padding: 0, fontSize: 10 } as const;

// AB#PAM-15, G-RPT-61 (AC1): the download icon saves the chart's SVG (a plain client-side download, no request). The same script as
// the UEI Alerts Trend; the guard keeps it installed once per page.
const CHART_DOWNLOAD_SCRIPT = `(function(){if(window.pamChartDownload)return;window.pamChartDownload=true;document.addEventListener('click',function(e){var t=e.target;var b=t&&t.closest?t.closest('[data-chart-download]'):null;if(!b)return;e.preventDefault();var root=b.parentNode;var svg=root&&root.querySelector('svg');if(!svg)return;var xml=new XMLSerializer().serializeToString(svg);var url=URL.createObjectURL(new Blob([xml],{type:'image/svg+xml'}));var a=document.createElement('a');a.href=url;a.download=b.getAttribute('data-chart-download')+'.svg';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},0);});})();`;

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
  // The three trend dates (yyyy-mm-dd) and one series per SF-425 alert over those dates.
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

// AB#PAM-15, G-RPT-61 (AC1, AC2) / G-RPT-55 and G-RPT-56: the SF-425 Delinquency Alert Trend (3 months, one line per SF-425 alert
// type). The card collapses (a details element, open by default) and has a download icon top right. Light grey grid lines, round
// point markers, the legend below the chart, month labels (e.g. "Oct '26") and no values table.
function Sf425DelinquencyTrendChart({ dates, series }: { dates: string[]; series: Sf425TrendSeries[] }) {
  const width = 600;
  const height = 240;
  const pad = 40;
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const x = (i: number) => (dates.length <= 1 ? width / 2 : pad + (i * (width - 2 * pad)) / (dates.length - 1));
  const y = (v: number) => height - pad - (v / max) * (height - 2 * pad);
  // The line colour of each alert (chartColor, line chart), by position in the series.
  const colorOf = (alert: string, si: number) => chartColor(alert, si, true);
  // Light grey horizontal grid lines at quarter steps of the axis.
  const gridSteps = [0, 1, 2, 3, 4];
  return (
    <div style={{ position: 'relative' }}>
      <details open className="sf425-delinquency-trend">
        <summary style={TREND_SUMMARY_STYLE}>
          <h2 id="sf425-delinquency-trend-h" style={TREND_TITLE_STYLE}>
            <span aria-hidden="true">{'▾ '}</span>SF-425 Delinquency Alert Trend
          </h2>
        </summary>
        <svg
          role="img"
          aria-labelledby="sf425-delinquency-trend-h"
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
        >
          {gridSteps.map((k) => (
            <line
              key={`grid-${k}`}
              x1={pad}
              x2={width - pad}
              y1={y((max * k) / 4)}
              y2={y((max * k) / 4)}
              stroke="#E5E5E5"
              strokeWidth={1}
            />
          ))}
          {series.map((s, si) => (
            <polyline
              key={s.alert}
              fill="none"
              stroke={colorOf(s.alert, si)}
              strokeWidth={2}
              points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
            />
          ))}
          {series.map((s, si) =>
            s.values.map((v, i) => (
              <circle key={`pt-${s.alert}-${i}`} cx={x(i)} cy={y(v)} r={3.5} fill={colorOf(s.alert, si)} />
            ))
          )}
          {dates.map((d, i) => (
            <text key={d} x={x(i)} y={height - 12} textAnchor="middle" fontSize={12}>
              {trendMonthLabel(d)}
            </text>
          ))}
        </svg>
        {/* AB#PAM-15, G-RPT-56 (AC3): the legend sits below the chart, with a round dot per line. */}
        <ul aria-label="SF-425 alert lines" style={LEGEND_STYLE}>
          {series.map((s, si) => (
            <li key={s.alert} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span aria-hidden="true" style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: colorOf(s.alert, si) }} />
              {s.alert}
            </li>
          ))}
        </ul>
      </details>
      {/* AB#PAM-15, G-RPT-56 (AC2): the download icon, top right of the card. */}
      <button
        type="button"
        data-chart-download="sf425-delinquency-alert-trend"
        aria-label="Download SF-425 Delinquency Alert Trend chart"
        title="Download chart"
        style={TREND_DOWNLOAD_STYLE}
      >
        <svg aria-hidden="true" focusable="false" width="12" height="12" viewBox="0 0 24 24">
          <path d="M12 3v12m0 0l-5-5m5 5l5-5M4 19h16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </button>
      <script dangerouslySetInnerHTML={{ __html: CHART_DOWNLOAD_SCRIPT }} />
    </div>
  );
}

// AB#FIX-06, FR-RPT-07 (criteria 1-3), AB#ST-032, FR-UI-17 (AC1): the SF-425s report. The "All SF-425s" card (tabs, filters
// and the grid) is on the left; the alert tiles, the status donut and the delinquency trend are on the right. Read-only; the values
// are rendered as React text (escaped).
export function Sf425AlertsReport({
  rows, tiles, statusChart, trendDays, trend, tab, tabHref, filters, options, paging, path, controls,
}: Sf425AlertsReportProps) {
  // AB#PAM-14, G-RPT-10 (AC8, AC9): the grid sorts by Alerts, descending, unless the link names another column.
  const sortBase = controls.returnTo || path;
  const sort = reportSortFrom(sortBase, 'alerts', 'desc');
  const shown = sortReportRows(rows, sort, SF425_SORT_VALUES).slice(paging.win.start, paging.win.end);
  const boxes: Record<string, ReactNode> = {};
  for (const [name, label] of Object.entries(FILTER_LABELS)) {
    boxes[name] = (
      <MultiFilterSelect name={name} label={label} selected={filters[name as keyof typeof FILTER_LABELS]} options={options[name] ?? []} />
    );
  }
  return (
    <main>
      <h1>SF-425s</h1>
      <div style={LAYOUT_STYLE}>
        <div style={MAIN_STYLE}>
          {/* AB#ST-032, AC1: the card "All SF-425s" with the grid tabs, the filters and the grid. */}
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
            {/* AB#FIX-06, criterion 3 / AB#ST-032, AC1: the Search box and the filters of the grid, three per row. */}
            {/* AB#PAM-10, FR-GRID-01 / FR-EXP-01 / FR-FLT-01 to FR-FLT-04: the shared grid controls; */}
            <ReportFilterForm
              gridKey={REPORT_GRIDS.sf425.key}
              gridName={REPORT_GRIDS.sf425.name}
              path={path}
              hidden={{ tab }}
              clearHref={`${path}?tab=${tab}`}
              controls={controls}
              rows={FILTER_ROWS}
              boxes={boxes}
            />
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
                    {/* AB#R-27, criterion 3 (AC3): the period date shows as M/D/YYYY (shared date format). */}
                    <td>{formatDisplayDate(r.reportingPeriod)}</td>
                    <td>{orEmptyDash(r.reportingFrequency.toUpperCase())}</td>
                    {/* AB#PAM-15, G-RPT-59 (AC2): the Report Status cell is right-aligned and uppercase, and wraps. */}
                    <td style={REPORT_STATUS_CELL_STYLE}>{orEmptyDash(r.reportStatus.toUpperCase())}</td>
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
          <Sf425DelinquencyTrendChart dates={trendDays} series={trend} />
        </aside>
      </div>
    </main>
  );
}
