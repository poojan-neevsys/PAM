import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { formatUsd } from './financialSummary';
import { MetricTrendLine } from './MetricTrend';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import { CARRYOVER_ALERT } from './carryoverAlerts';
import type { CarryoverAlertRow, CarryoverFilters, CarryoverTile, CarryoverTotals } from './carryoverAlerts';
import { TREND_DAYS_DEFAULT } from './metricTrends';

const TILE_LABEL = 'Grants with Available Carryover';

// AB#P-10, criterion 4 (screen 15, 00-shared.md Filter bar): the filter boxes in the order of the screen. Row 1 holds the
// Search box, the first five boxes and the Export and Refresh buttons; row 2 holds the rest, the ALERT box last.
// Each entry is the query-string name of the box, its label and the key of its choices (options) and value (filters).
type FilterName = keyof Omit<CarryoverFilters, 'q'>;
const FILTER_ROW_1: { name: FilterName; label: string }[] = [
  { name: 'portfolio', label: 'Portfolio' },
  { name: 'region', label: 'Region' },
  { name: 'grantProgram', label: 'Grant Program' },
  { name: 'programOffice', label: 'Program Office' },
  { name: 'recipient', label: 'Recipient' },
];
const FILTER_ROW_2: { name: FilterName; label: string }[] = [
  { name: 'gsModule', label: 'GMM/MGM' },
  { name: 'gms', label: 'GMS' },
  { name: 'gmo', label: 'GMO' },
  { name: 'po', label: 'PO' },
  { name: 'pao', label: 'PAO' },
  { name: 'alert', label: 'Alert' },
];

// AB#P-10, criterion 4: the look of a filter box, the same as the shared filter bar (00-shared.md): 1px #D4D4D4 border, 28px high,
// the label in 9px bold UPPERCASE with a thin divider, the value, and a caret at the right edge.
const BOX_STYLE = {
  display: 'flex',
  alignItems: 'center',
  flex: '1 1 180px',
  minWidth: 0,
  height: 28,
  boxSizing: 'border-box',
  border: '1px solid #D4D4D4',
  background: '#FFFFFF',
  padding: '0 6px 0 8px',
  gap: 6,
  fontFamily: '"Open Sans","Segoe UI",Arial,sans-serif',
  color: '#222222',
} as const;
const BOX_LABEL_STYLE = {
  flex: 'none',
  fontSize: 9,
  fontWeight: 700,
  textTransform: 'uppercase',
  whiteSpace: 'nowrap',
  lineHeight: '26px',
  paddingRight: 6,
  borderRight: '1px solid #D4D4D4',
} as const;
const BOX_SELECT_STYLE = {
  flex: '1 1 auto',
  minWidth: 0,
  height: '100%',
  border: 0,
  background: 'transparent',
  fontFamily: 'inherit',
  fontSize: 11,
  fontWeight: 700,
  color: '#222222',
} as const;
const ROW_STYLE = { display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 8 } as const;
const ICON_BUTTON_STYLE = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flex: 'none',
  width: 28,
  height: 28,
  boxSizing: 'border-box',
  border: '1px solid #D4D4D4',
  background: '#FFFFFF',
  color: '#264A64',
  fontSize: 13,
  textDecoration: 'none',
} as const;

export interface CarryoverAlertsReportProps {
  // The rows of the grid: the rows that match the search and the filters.
  rows: CarryoverAlertRow[];
  // The tile counts over all Carryover rows (not affected by the grid filters).
  tile: CarryoverTile;
  // AB#P-10, criterion 6: the Remaining Amount total of the Carryover rows, shown as a tile.
  totals?: CarryoverTotals;
  paging: GridPaging;
  // The filter values in use (the defaults when absent).
  filters?: CarryoverFilters;
  // The choices of each filter box, from all Carryover rows (not only the rows that match the filters).
  options?: Record<string, string[]>;
  // The page path the filter form submits to, and the links of Export and Refresh.
  path?: string;
  exportHref?: string;
  refreshHref?: string;
}

// AB#P-10, criteria 1-4, 6-7 (FR-RPT-02, FR-EXP-01, FR-GRID-01, FR-FLT-01): the Carryover report. Two columns: the "All Carryovers" card
// (about 73%) holds the search, the filter boxes and the grid; the "Carryover Alerts" card (about 26%) holds the tiles. Read-only; the
// values are rendered as React text (escaped). The filters are applied by the server (GET form), so the grid pages over the rows that
// match them.
export function CarryoverAlertsReport({
  rows, tile, totals, paging, filters, options, path, exportHref, refreshHref,
}: CarryoverAlertsReportProps) {
  const shown = rows.slice(paging.win.start, paging.win.end);
  const action = path ?? '/reports/carryover-alerts';
  const values: CarryoverFilters = filters ?? {
    q: '', portfolio: '', region: '', grantProgram: '', programOffice: '', recipient: '',
    gsModule: '', gms: '', gmo: '', po: '', pao: '', alert: CARRYOVER_ALERT,
  };
  // The choices come from the page (options); the ALERT box offers the Carryover alert only.
  const choicesFor = (name: FilterName): string[] => (name === 'alert' ? [CARRYOVER_ALERT] : options?.[name] ?? []);
  const renderFilter = ({ name, label }: { name: FilterName; label: string }) => {
    const id = `carryover-filter-${name}`;
    return (
      <div key={name} style={BOX_STYLE}>
        <label htmlFor={id} style={BOX_LABEL_STYLE}>{label}</label>
        {/* AB#P-10, criterion 3: the box holds one value; "Any" is the empty value. */}
        <select id={id} name={name} defaultValue={values[name]} style={BOX_SELECT_STYLE}>
          <option value="">Any</option>
          {choicesFor(name).map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>
    );
  };
  return (
    <main>
      <h1>Carryover</h1>
      <div className="report-cols">
      <div className="report-main">
      <section className="card" aria-labelledby="carryover-grid-h">
        <h2 id="carryover-grid-h">All Carryovers</h2>
        {/* AB#P-10, criteria 2-4: the search box, the filter boxes (row 1 then row 2) and the Export and Refresh buttons. */}
        <form method="get" action={action} aria-label="Carryover filters">
          <div style={ROW_STYLE}>
            <div style={{ ...BOX_STYLE, flex: '1 1 240px' }}>
              <label htmlFor="carryover-search" style={{ ...BOX_LABEL_STYLE, borderRight: 0 }}>Search</label>
              <input
                id="carryover-search"
                type="search"
                name="q"
                defaultValue={values.q}
                placeholder="Search using keywords"
                style={{ ...BOX_SELECT_STYLE, fontWeight: 400, fontSize: 11 }}
              />
              <button type="submit" style={{ flex: 'none', height: 20, padding: '0 6px', border: '1px solid #264A64', background: '#FFFFFF', color: '#264A64', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', cursor: 'pointer' }}>
                Search
              </button>
            </div>
            {FILTER_ROW_1.map((f) => renderFilter(f))}
            <div style={{ display: 'flex', gap: 6, marginLeft: 'auto', flex: 'none' }}>
              {exportHref !== undefined && (
                <a id="carryover-export" href={exportHref} aria-label="Export carryover rows to Excel" title="Export to Excel" style={ICON_BUTTON_STYLE}>
                  <span aria-hidden="true">&#x2B07;</span>
                </a>
              )}
              {/* AB#P-10, criterion 4 (screen 15): the Saved filters button between Export and Refresh (Manage My Filters). */}
              <a id="carryover-saved-filters" href="/saved-filters" aria-label="Saved filters" title="Saved filters" style={ICON_BUTTON_STYLE}>
                <svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 24 24">
                  <path d="M3 4h18l-7 8.5V19l-4 2v-8.5z" fill="currentColor" />
                </svg>
              </a>
              {refreshHref !== undefined && (
                <a id="carryover-refresh" href={refreshHref} aria-label="Refresh" title="Refresh" style={ICON_BUTTON_STYLE}>
                  <span aria-hidden="true">&#x27F3;</span>
                </a>
              )}
            </div>
          </div>
          <div style={ROW_STYLE}>
            {FILTER_ROW_2.map((f) => renderFilter(f))}
          </div>
        </form>
        {/* AB#P-10, criterion 4: the grid columns of the screen. */}
        <table>
          <caption>{`Grants with the ${CARRYOVER_ALERT} alert`}</caption>
          <thead>
            <tr>
              <th scope="col">FAIN</th>
              <th scope="col">Recipient</th>
              <th scope="col">Project Period</th>
              <th scope="col">Days Until Project Period End Date</th>
              <th scope="col">Remaining Amount</th>
              <th scope="col">Status</th>
              <th scope="col">GMS</th>
              <th scope="col">GMO</th>
              <th scope="col">PO</th>
              <th scope="col">PAO</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.grantId}>
                {/* AB#P-10, criterion 7: the FAIN opens Grant Detail. */}
                <td><ValueLink href={grantDetailHref(r.grantId)} value={r.fain} /></td>
                <td><ValueLink href={recipientDetailHref(r.recipient)} value={r.recipient} /></td>
                <td>
                  {r.projectPeriodStart.trim() === '' && r.projectPeriodEnd.trim() === ''
                    ? EMPTY_VALUE
                    : `${orEmptyDash(r.projectPeriodStart)} to ${orEmptyDash(r.projectPeriodEnd)}`}
                </td>
                <td>{r.daysUntilEnd === null ? EMPTY_VALUE : String(r.daysUntilEnd)}</td>
                <td>{formatUsd(r.remaining)}</td>
                <td>{orEmptyDash(r.status)}</td>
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
        <Pager idPrefix="carryover-alerts" label="Carryover pages" total={rows.length} {...paging} />
      </section>
      </div>
      {/* AB#ST-024, criterion 1 / AB#P-10, criterion 6: the "Carryover Alerts" card on the right: the grants tile and the Remaining Amount tile. */}
      <div className="report-side">
      <section className="card" aria-labelledby="carryover-alerts-h">
        <h2 id="carryover-alerts-h">Carryover Alerts</h2>
        <ul className="report-tiles" aria-label="Carryover alert totals" style={{ listStyle: 'none', paddingLeft: 0 }}>
          <li>
            <span className="tile-label">{TILE_LABEL}</span>{' '}
            <strong className="tile-count">{tile.today}</strong>
            <MetricTrendLine today={tile.today} earlier={tile.earlier} days={TREND_DAYS_DEFAULT} />
          </li>
          {totals !== undefined && (
            <li>
              <span className="tile-label">Remaining Amount Total</span>{' '}
              <strong className="tile-count">{formatUsd(totals.remaining)}</strong>
              {totals.percent !== null && (
                <span className="tile-detail">{` ${totals.percent}% of the authorized amount`}</span>
              )}
            </li>
          )}
        </ul>
      </section>
      </div>
      </div>
    </main>
  );
}
