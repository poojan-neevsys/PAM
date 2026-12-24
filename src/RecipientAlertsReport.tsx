import type { ReactNode } from 'react';
import { MultiFilterSelect } from './ContactsByGrant';
import { ReportFilterForm } from './ReportGridControls';
import type { ReportControls } from './ReportGridControls';
import { REPORT_GRIDS } from './reportGrid';
import { orEmptyDash } from './emptyValue';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, recipientDetailHref } from './RecordLinks';
import { AlertBadges } from './PaymentRequestsQueue';
import { NEW_RECIPIENT_ALERT, UEI_ALERT_TYPES, trendMonthLabel } from './recipientAlerts';
import type { RecipientAlertsView, UeiAlertRow, UeiAlertTile, UeiTrendSeries } from './recipientAlerts';
import type { RecipientGridFilters } from './recipientGrid';
import { chartColor } from './chartPalette';

// AB#ST-030, AC1 (21-22 spec): two columns, the main card on the left and the alert summary on the right.
// AB#PAM-14, G-RPT-51 (AC2): the main card takes 73% of the row and the right cards 26% (1% between them).
const LAYOUT_STYLE = { display: 'flex', flexWrap: 'wrap', rowGap: '1rem', columnGap: '1%', alignItems: 'flex-start' } as const;
const MAIN_STYLE = { flex: '0 0 73%', maxWidth: '73%', minWidth: 0 } as const;
const RAIL_STYLE = { flex: '0 0 26%', maxWidth: '26%', minWidth: 0 } as const;
// AB#PAM-14, G-RPT-51: a white card with a title rule (the cards of the Appian screen).
const CARD_STYLE = {
  background: '#fff', border: '1px solid #d9d9d9', borderRadius: 4, padding: '0.75rem', marginBottom: '1rem', boxSizing: 'border-box',
  minWidth: 0,
} as const;
const CARD_TITLE_STYLE = { marginTop: 0, paddingBottom: '0.25rem', borderBottom: '1px solid #d9d9d9', fontSize: '1rem' } as const;
// AB#PAM-14, G-RPT-56 (AC2): the trend card's title is its collapsible summary; the download icon sits top right of the card.
const TREND_SUMMARY_STYLE = { display: 'block', listStyle: 'none', cursor: 'pointer' } as const;
const TREND_TITLE_STYLE = { ...CARD_TITLE_STYLE, marginBottom: 0 } as const;
const TREND_DOWNLOAD_STYLE = {
  position: 'absolute', top: 0, right: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28,
  boxSizing: 'border-box', border: '1px solid #D4D4D4', background: '#FFFFFF', color: '#264A64', cursor: 'pointer', padding: 0,
} as const;
// AB#PAM-14, G-RPT-56 (AC3): the legend below the chart.
const LEGEND_STYLE = { listStyle: 'none', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0.25rem 1rem', margin: '0.5rem 0 0', padding: 0, fontSize: 10 } as const;
// AB#PAM-14, G-RPT-50 (AC1): page tabs, uppercase 10px bold #264A64; the active tab is a navy pill with white text.
const TAB_LIST_STYLE = { display: 'flex', gap: '0.5rem', listStyle: 'none', padding: 0, margin: '0 0 0.75rem' } as const;
const TAB_LINK_STYLE = {
  display: 'inline-block', padding: '0.3rem 0.75rem', borderRadius: 999, fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
  color: '#264A64', textDecoration: 'none',
} as const;
const TAB_ACTIVE_STYLE = { ...TAB_LINK_STYLE, background: '#1B365D', color: '#fff' } as const;
// AB#PAM-14, G-RPT-52 (AC3): row 1 holds the search, Portfolio, Region and Grant Program (the icons are the last column);
// row 2 holds Program Office, State/Territory, Business Type and Alert.
const FILTER_ROWS: string[][] = [
  ['portfolio', 'region', 'grantProgram'],
  ['programOffice', 'recipientState', 'businessType', 'alert'],
];
// AB#ST-030, AC1: the tiles sit side by side (UEI: 2 by 3; New Recipient: 2 in a row).
const TILE_GRID_STYLE = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.5rem', listStyle: 'none', padding: 0 } as const;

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

// AB#PAM-14, G-RPT-56 (AC2): the download icon of the trend card saves the chart's SVG (a plain client-side download, no request).
const CHART_DOWNLOAD_SCRIPT = `(function(){if(window.pamChartDownload)return;window.pamChartDownload=true;document.addEventListener('click',function(e){var t=e.target;var b=t&&t.closest?t.closest('[data-chart-download]'):null;if(!b)return;e.preventDefault();var root=b.parentNode;var svg=root&&root.querySelector('svg');if(!svg)return;var xml=new XMLSerializer().serializeToString(svg);var url=URL.createObjectURL(new Blob([xml],{type:'image/svg+xml'}));var a=document.createElement('a');a.href=url;a.download=b.getAttribute('data-chart-download')+'.svg';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},0);});})();`;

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
  // AB#PAM-10: the shared grid controls (keyword, export, saved filters) of this request.
  controls?: ReportControls;
}

// AB#ST-010, FR-RPT-09: the tiles of a view, as a list of labelled counts.
function TileList({ label, tiles }: { label: string; tiles: UeiAlertTile[] }) {
  return (
    <ul className="report-tiles" aria-label={label} style={TILE_GRID_STYLE}>
      {tiles.map((t) => (
        <li key={t.label}>
          <span className="tile-label">{t.label}</span>{' '}
          <strong className="tile-count">{Number(t.count).toLocaleString('en-US')}</strong>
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

// AB#ST-010, criterion 2 / AB#PAM-14, G-RPT-55 and G-RPT-56 (AC1-AC4): the UEI Alerts Trend chart (3 months, one line per alert).
// The card collapses (a details element, open by default) and has a download icon top right. Light grey grid lines, round point
// markers, the legend below the chart, and no values table.
function UeiAlertsTrendChart({ dates, series }: { dates: string[]; series: UeiTrendSeries[] }) {
  const width = 600;
  const height = 240;
  const pad = 40;
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const x = (i: number) => (dates.length <= 1 ? width / 2 : pad + (i * (width - 2 * pad)) / (dates.length - 1));
  const y = (v: number) => height - pad - (v / max) * (height - 2 * pad);
  // AB#PAM-14, G-RPT-55 (AC1): the fixed line colour of each alert (chartColor, line chart).
  const colorOf = (alert: string, si: number) => chartColor(alert, si, true);
  // Light grey horizontal grid lines at quarter steps of the axis.
  const gridSteps = [0, 1, 2, 3, 4];
  return (
    <div style={{ position: 'relative' }}>
      <details open className="uei-alerts-trend">
        <summary style={TREND_SUMMARY_STYLE}>
          <h2 id="uei-alerts-trend-h" style={TREND_TITLE_STYLE}>
            <span aria-hidden="true">{'▾ '}</span>UEI Alerts Trend
          </h2>
        </summary>
        <svg role="img" aria-labelledby="uei-alerts-trend-h" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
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
        {/* AB#PAM-14, G-RPT-56 (AC3): the legend sits below the chart, with a round dot per line. */}
        <ul aria-label="UEI alert lines" style={LEGEND_STYLE}>
          {series.map((s, si) => (
            <li key={s.alert} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span aria-hidden="true" style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: colorOf(s.alert, si) }} />
              {s.alert}
            </li>
          ))}
        </ul>
      </details>
      {/* AB#PAM-14, G-RPT-56 (AC2): the download icon, top right of the card. */}
      <button
        type="button"
        data-chart-download="uei-alerts-trend"
        aria-label="Download UEI Alerts Trend chart"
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

// AB#ST-010, FR-RPT-09 (criteria 1-3): the Recipient Alerts report, two views (UEI by default, New Recipient). Read-only; values
// are rendered as React text (escaped).
export function RecipientAlertsReport({
  view, tiles, newTiles, trendDates, trend, rows, filters, options, paging, path, viewHref, controls,
}: RecipientAlertsReportProps) {
  const shown = rows.slice(paging.win.start, paging.win.end);
  const isNew = view === 'new';
  const caption = isNew ? 'New Recipient alerts' : 'UEI alerts';
  // The filter boxes, by filter key (placed on the rows by FILTER_ROWS).
  const boxes: Record<string, ReactNode> = {};
  for (const f of FILTERS) {
    boxes[f.name] = (
      <MultiFilterSelect
        name={f.name}
        label={f.label}
        selected={f.name === 'alert' && (filters.alert ?? []).length === 0
          ? (isNew ? [NEW_RECIPIENT_ALERT] : [...UEI_ALERT_TYPES])
          : (filters[f.name] ?? [])}
        options={options[f.name] ?? []}
      />
    );
  }
  return (
    <main>
      <h1>Recipient Alerts</h1>
      {/* AB#ST-010, FR-RPT-09: the two views of the page; the UEI view is the default. */}
      <nav aria-label="Recipient Alerts views">
        <ul style={TAB_LIST_STYLE}>
          <li>
            <a href={viewHref('uei')} aria-current={isNew ? undefined : 'page'} style={isNew ? TAB_LINK_STYLE : TAB_ACTIVE_STYLE}>UEI</a>
          </li>
          <li>
            <a href={viewHref('new')} aria-current={isNew ? 'page' : undefined} style={isNew ? TAB_ACTIVE_STYLE : TAB_LINK_STYLE}>NEW RECIPIENT</a>
          </li>
        </ul>
      </nav>
      <div style={LAYOUT_STYLE}>
        <div style={MAIN_STYLE}>
          {/* AB#ST-030, AC1 (21-22 spec): the card of the view: "All UEI's" or "All New Recipient's". */}
          <section className="recipient-alerts-card" style={CARD_STYLE} aria-labelledby="rec-alerts-card-h">
            <h2 id="rec-alerts-card-h" style={CARD_TITLE_STYLE}>{isNew ? "All New Recipient's" : "All UEI's"}</h2>
            {/* AB#ST-010, criterion 3 / AB#ST-030, AC1: the filters of the view (the same seven filters in both views). The ALERT
                filter defaults to the view's alert: the UEI alerts on the UEI tab, "New Recipient" on the New Recipient tab. */}
            {/* AB#PAM-10, FR-GRID-01 / FR-EXP-01 / FR-FLT-01 to FR-FLT-04: the shared grid controls (search, export, saved filters). */}
            <ReportFilterForm
              gridKey={REPORT_GRIDS.uei.key}
              gridName={REPORT_GRIDS.uei.name}
              path={path}
              hidden={isNew ? { view: 'new' } : {}}
              clearHref={viewHref(view)}
              controls={controls}
              rows={FILTER_ROWS}
              boxes={boxes}
            />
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
                    {/* AB#R-48, criterion 6: the Alert column shows the shared colored alert tag (AlertBadges, as on the Recipients grid). */}
                    <td><AlertBadges alerts={[r.alert]} all /></td>
                    <td>{String(r.activeGrants)}</td>
                    <td>{orEmptyDash(r.uei)}</td>
                    <td>{orEmptyDash(r.expirationDate)}</td>
                    {/* AB#R-27, criterion 2 (AC2): no expiration date shows the dash, never "null". */}
                    <td>{orEmptyDash(r.daysFromExpiration === null || r.daysFromExpiration === undefined ? null : String(r.daysFromExpiration))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {/* MSG-07 / ST-009, criterion 1: a grid with no rows shows "No items available". */}
            {shown.length === 0 && <NoItemsMessage />}
            {/* AB#ST-013, FR-GRID-03: paging controls and the count of the rows. */}
            <Pager idPrefix="recipient-alerts" label="Recipient Alerts pages" total={rows.length} {...paging} />
          </section>
        </div>
        {/* AB#ST-030, AC1 / AC2: the right-side column: the tiles of the view, then (UEI tab) the UEI Alerts Trend chart. */}
        <aside style={RAIL_STYLE} aria-label="Alert summary">
          {!isNew && (
            <section className="recipient-alerts-card" style={CARD_STYLE} aria-labelledby="rec-alerts-metrics-h">
              <h2 id="rec-alerts-metrics-h" style={CARD_TITLE_STYLE}>UEI Alerts</h2>
              <TileList label="UEI alert totals" tiles={tiles} />
            </section>
          )}
          {/* AB#ST-010, FR-RPT-09: the New Recipient view's tiles (Active UEIs; Total New Recipient Alerts). */}
          {isNew && (
            <section className="recipient-alerts-card" style={CARD_STYLE} aria-labelledby="rec-alerts-new-metrics-h">
              <h2 id="rec-alerts-new-metrics-h" style={CARD_TITLE_STYLE}>New Recipient Alerts</h2>
              <TileList label="New Recipient alert totals" tiles={newTiles} />
            </section>
          )}
          {/* AB#ST-030, AC2: the UEI Alerts Trend line chart (UEI tab only). */}
          {!isNew && (
            <div className="recipient-alerts-card" style={CARD_STYLE}>
              <UeiAlertsTrendChart dates={trendDates} series={trend} />
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
