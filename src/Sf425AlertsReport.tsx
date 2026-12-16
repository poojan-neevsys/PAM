import { AlertCharts } from './AlertCharts';
import { MultiFilterSelect } from './ContactsByGrant';
import { FilterSearchBox } from './gridControls';
import { orEmptyDash } from './emptyValue';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import { trendMonthLabel } from './recipientAlerts';
import type { Sf425AlertFilters, Sf425AlertRow, Sf425AlertsTab, Sf425AlertTiles, Sf425TrendSeries } from './sf425Alerts';

// AB#FIX-06, criterion 1: the two tabs, in order.
const TABS: { tab: Sf425AlertsTab; label: string }[] = [
  { tab: 'active', label: 'Active' },
  { tab: 'all', label: 'All' },
];

// The filters of the grid, in the order of the screen (the Search box comes first).
const SELECT_FILTERS: { name: keyof Omit<Sf425AlertFilters, 'q'>; label: string }[] = [
  { name: 'portfolio', label: 'Portfolio' },
  { name: 'region', label: 'Region' },
  { name: 'grantProgram', label: 'Grant Program' },
  { name: 'programOffice', label: 'Program Office' },
  { name: 'gsModule', label: 'GMM/MGM' },
  { name: 'frequency', label: 'Frequency' },
  { name: 'status', label: 'Status' },
  { name: 'gms', label: 'GMS' },
  { name: 'gmo', label: 'GMO' },
  { name: 'po', label: 'PO' },
  { name: 'pao', label: 'PAO' },
  { name: 'alert', label: 'Alert' },
];

const LINE_COLORS = ['#005FAA', '#C0392B', '#2E7D32', '#7B1FA2'];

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
}

// AB#FIX-06, criterion 1 (SF-425 Delinquency Alert Trend): one line per SF-425 alert, labelled by month. The values are also listed
// in a table, so the figures can be read without the drawing.
function Sf425TrendChart({ days, series }: { days: string[]; series: Sf425TrendSeries[] }) {
  const width = 600;
  const height = 240;
  const pad = 40;
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const x = (i: number) => (days.length <= 1 ? width / 2 : pad + (i * (width - 2 * pad)) / (days.length - 1));
  const y = (v: number) => height - pad - (v / max) * (height - 2 * pad);
  // The month starts are the labelled points (the first day of each month of the window).
  const months = days.map((d, i) => ({ day: d, index: i })).filter((m) => m.day.endsWith('-01'));
  return (
    <div className="sf425-alerts-trend">
      <h3 id="sf425-trend-h">SF-425 Delinquency Alert Trend</h3>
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
        {months.map((m) => (
          <text key={m.day} x={x(m.index)} y={height - 12} textAnchor="middle" fontSize={12}>
            {trendMonthLabel(m.day)}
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
        <caption>SF-425 Delinquency Alert Trend values</caption>
        <thead>
          <tr>
            <th scope="col">Alert</th>
            {months.map((m) => (
              <th key={m.day} scope="col">{trendMonthLabel(m.day)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {series.map((s) => (
            <tr key={s.alert}>
              <th scope="row">{s.alert}</th>
              {months.map((m) => (
                <td key={m.day}>{String(s.values[m.index] ?? 0)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// AB#FIX-06, FR-RPT-07 (criteria 1-3): the SF-425 Alerts report with the Active and All tabs. Read-only; the values are rendered as
// React text (escaped).
export function Sf425AlertsReport({
  rows, tiles, statusChart, trendDays, trend, tab, tabHref, filters, options, paging, path,
}: Sf425AlertsReportProps) {
  const shown = rows.slice(paging.win.start, paging.win.end);
  return (
    <main>
      <h1>SF-425 Alerts</h1>
      {/* AB#FIX-06, criterion 1: the tiles, the status donut and the delinquency trend. */}
      <section aria-labelledby="sf425-metrics-h">
        <h2 id="sf425-metrics-h">SF-425 Metrics</h2>
        <ul className="report-tiles" aria-label="SF-425 alert totals">
          <li>
            <span className="tile-label">Total Active Grants with SF-425 Alerts</span>{' '}
            <strong className="tile-count">{String(tiles.grantsWithAlerts)}</strong>{' '}
            <span className="tile-detail">{`${tiles.percent}% of Active Grants`}</span>
          </li>
          {tiles.reportTiles.map((t) => (
            <li key={t.tile}>
              <span className="tile-label">{t.tile}</span>{' '}
              <strong className="tile-count">{String(t.count)}</strong>
            </li>
          ))}
        </ul>
        <AlertCharts title="SF-425 Status Breakdown" idPrefix="sf425-status" items={statusChart} />
        <Sf425TrendChart days={trendDays} series={trend} />
      </section>
      <nav className="view-tabs" aria-label="SF-425 Alerts tabs">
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
      {/* AB#FIX-06, criterion 3: the Search box and the filters of the grid. */}
      <form method="get" action={path} aria-label="Filters">
        <input type="hidden" name="tab" value={tab} />
        <FilterSearchBox id="sf425-alerts-q" name="q" value={filters.q} />
        {SELECT_FILTERS.map((f) => (
          <MultiFilterSelect
            key={f.name}
            name={f.name}
            label={f.label}
            selected={filters[f.name]}
            options={options[f.name] ?? []}
          />
        ))}
        <button type="submit">Apply filters</button>{' '}
        <a id="sf425-alerts-clear" href={`${path}?tab=${tab}`}>Clear Filters</a>
      </form>
      {/* AB#FIX-06, criterion 2: one row per SF-425 report with an SF-425 alert, with the listed columns. */}
      <table>
        <caption>{tab === 'all' ? 'All SF-425 reports with SF-425 alerts' : 'Active SF-425 reports with SF-425 alerts'}</caption>
        <thead>
          <tr>
            <th scope="col">Document Number</th>
            <th scope="col">Alerts</th>
            <th scope="col">FAIN</th>
            <th scope="col">Recipient</th>
            <th scope="col">Reporting Period</th>
            <th scope="col">Reporting Frequency</th>
            <th scope="col">Report Status</th>
            <th scope="col">GMS</th>
            <th scope="col">GMO</th>
            <th scope="col">PO</th>
            <th scope="col">PAO</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r, i) => (
            <tr key={`${r.grantId}-${r.documentNumber}-${paging.win.start + i}`}>
              <td>{orEmptyDash(r.documentNumber)}</td>
              <td>{orEmptyDash(r.alerts.join(', '))}</td>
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
    </main>
  );
}
