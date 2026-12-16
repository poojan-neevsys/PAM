import { MultiFilterSelect } from './ContactsByGrant';
import { orEmptyDash } from './emptyValue';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, recipientDetailHref } from './RecordLinks';
import { trendMonthLabel } from './recipientAlerts';
import type { RecipientAlertsView, UeiAlertRow, UeiAlertTile, UeiTrendSeries } from './recipientAlerts';
import type { RecipientGridFilters } from './recipientGrid';

// The filters of the UEI view, in the order of the screen.
const FILTERS: { name: keyof RecipientGridFilters; label: string }[] = [
  { name: 'portfolio', label: 'Portfolio' },
  { name: 'region', label: 'Region' },
  { name: 'grantProgram', label: 'Grant Program' },
  { name: 'programOffice', label: 'Program Office' },
  { name: 'recipientState', label: 'State/Territory' },
  { name: 'businessType', label: 'Business Type' },
  { name: 'alert', label: 'Alert' },
];

const LINE_COLORS = ['#005FAA', '#C0392B', '#2E7D32', '#7B1FA2'];

export interface RecipientAlertsReportProps {
  // The view shown: UEI (default) or New Recipient.
  view: RecipientAlertsView;
  tiles: UeiAlertTile[];
  // The tiles of the New Recipient view.
  newTiles: UeiAlertTile[];
  trendDates: string[];
  trend: UeiTrendSeries[];
  rows: UeiAlertRow[];
  filters: RecipientGridFilters;
  // The choices of each filter.
  options: Record<string, string[]>;
  paging: GridPaging;
  // The path the report is served on; the filter form submits to it.
  path: string;
  // The link of each view (keeps the page's path and view parameter).
  viewHref: (view: RecipientAlertsView) => string;
}

// AB#ST-010, FR-RPT-09: the tiles of a view, as a list of labelled counts.
function TileList({ label, tiles }: { label: string; tiles: UeiAlertTile[] }) {
  return (
    <ul className="report-tiles" aria-label={label}>
      {tiles.map((t) => (
        <li key={t.label}>
          <span className="tile-label">{t.label}</span>{' '}
          <strong className="tile-count">{String(t.count)}</strong>
          {t.trend !== '' && (
            <>
              {' '}
              <span className="metric-trend">{t.trend}</span>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

// AB#ST-010, criterion 2: the UEI Alerts Trend chart (3 months, one line per alert). The values are also listed in a table,
// so the chart's figures can be read without the drawing.
function UeiAlertsTrendChart({ dates, series }: { dates: string[]; series: UeiTrendSeries[] }) {
  const width = 600;
  const height = 240;
  const pad = 40;
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const x = (i: number) => (dates.length <= 1 ? width / 2 : pad + (i * (width - 2 * pad)) / (dates.length - 1));
  const y = (v: number) => height - pad - (v / max) * (height - 2 * pad);
  return (
    <div className="uei-alerts-trend">
      <h3 id="uei-alerts-trend-h">UEI Alerts Trend</h3>
      <svg role="img" aria-labelledby="uei-alerts-trend-h" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {series.map((s, si) => (
          <polyline
            key={s.alert}
            fill="none"
            stroke={LINE_COLORS[si % LINE_COLORS.length]}
            strokeWidth={2}
            points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
          />
        ))}
        {dates.map((d, i) => (
          <text key={d} x={x(i)} y={height - 12} textAnchor="middle" fontSize={12}>
            {trendMonthLabel(d)}
          </text>
        ))}
      </svg>
      <ul aria-label="UEI alert lines">
        {series.map((s, si) => (
          <li key={s.alert}>
            <span aria-hidden="true" style={{ color: LINE_COLORS[si % LINE_COLORS.length] }}>{'■'}</span>{' '}
            {s.alert}
          </li>
        ))}
      </ul>
      <table>
        <caption>UEI Alerts Trend values</caption>
        <thead>
          <tr>
            <th scope="col">Alert</th>
            {dates.map((d) => (
              <th key={d} scope="col">{trendMonthLabel(d)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {series.map((s) => (
            <tr key={s.alert}>
              <th scope="row">{s.alert}</th>
              {s.values.map((v, i) => (
                <td key={i}>{String(v)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// AB#ST-010, FR-RPT-09 (criteria 1-3): the Recipient Alerts report, two views (UEI by default, New Recipient). Read-only; values
// are rendered as React text (escaped).
export function RecipientAlertsReport({
  view, tiles, newTiles, trendDates, trend, rows, filters, options, paging, path, viewHref,
}: RecipientAlertsReportProps) {
  const shown = rows.slice(paging.win.start, paging.win.end);
  const isNew = view === 'new';
  const caption = isNew ? 'New Recipient alerts' : 'UEI alerts';
  return (
    <main>
      <h1>Recipient Alerts</h1>
      {/* AB#ST-010, FR-RPT-09: the two views of the page; the UEI view is the default. */}
      <nav aria-label="Recipient Alerts views">
        <ul>
          <li>
            <a href={viewHref('uei')} aria-current={isNew ? undefined : 'page'}>UEI</a>
          </li>
          <li>
            <a href={viewHref('new')} aria-current={isNew ? 'page' : undefined}>New Recipient</a>
          </li>
        </ul>
      </nav>
      {/* AB#ST-010, criterion 1: the UEI view is the default view; its tiles and the trend chart. */}
      {!isNew && (
        <section aria-labelledby="rec-alerts-metrics-h">
          <h2 id="rec-alerts-metrics-h">UEI Metrics</h2>
          <TileList label="UEI alert totals" tiles={tiles} />
          <UeiAlertsTrendChart dates={trendDates} series={trend} />
        </section>
      )}
      {/* AB#ST-010, FR-RPT-09: the New Recipient view's tiles (Active UEIs; Total New Recipient Alerts). */}
      {isNew && (
        <section aria-labelledby="rec-alerts-new-metrics-h">
          <h2 id="rec-alerts-new-metrics-h">New Recipient Metrics</h2>
          <TileList label="New Recipient alert totals" tiles={newTiles} />
        </section>
      )}
      {/* AB#ST-010, criterion 3: the filters of the view (the same seven filters in both views). */}
      <form method="get" action={path} aria-label="Filters">
        {isNew && <input type="hidden" name="view" value="new" />}
        {FILTERS.map((f) => (
          <MultiFilterSelect
            key={f.name}
            name={f.name}
            label={f.label}
            selected={filters[f.name] ?? []}
            options={options[f.name] ?? []}
          />
        ))}
        <button type="submit">Apply filters</button>{' '}
        <a id="recipient-alerts-clear" href={viewHref(view)}>Clear Filters</a>
      </form>
      {/* AB#ST-010, criterion 2: one row per recipient UEI in an alert window, with the listed columns (both views). */}
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Recipient</th>
            <th scope="col">Alert</th>
            <th scope="col">Active Grants</th>
            <th scope="col">UEI</th>
            <th scope="col">Expiration Date</th>
            <th scope="col">Days from Expiration</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r, i) => (
            <tr key={`${r.recipient}-${r.uei}-${paging.win.start + i}`}>
              <td>{r.named ? <ValueLink href={recipientDetailHref(r.recipient)} value={r.recipient} /> : orEmptyDash(r.recipient)}</td>
              <td>{orEmptyDash(r.alert)}</td>
              <td>{String(r.activeGrants)}</td>
              <td>{orEmptyDash(r.uei)}</td>
              <td>{orEmptyDash(r.expirationDate)}</td>
              <td>{String(r.daysFromExpiration)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* MSG-07 / ST-009, criterion 1: a grid with no rows shows "No items available". */}
      {shown.length === 0 && <NoItemsMessage />}
      {/* AB#ST-013, FR-GRID-03: paging controls and the count of the rows. */}
      <Pager idPrefix="recipient-alerts" label="Recipient Alerts pages" total={rows.length} {...paging} />
    </main>
  );
}
