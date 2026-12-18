import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { FilterIconButtons, FilterSearchBox, GridFilterSelect } from './gridControls';
import type { GridFilterOption } from './gridControls';
import { MetricTrendLine } from './MetricTrend';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import { CLOSEOUT_TILES } from './closeoutAlerts';
import type { CloseoutAlertRow, CloseoutFilters, CloseoutTile } from './closeoutAlerts';
import { TREND_DAYS_DEFAULT } from './metricTrends';

// AB#ST-025, criterion 1 (spec 16-reports-closeout.md): the filter boxes of the card, in the order of the spec (screen 16).
// Row 1 holds the Search box and the first five boxes, row 2 the rest; the ALERT box is last.
type CloseoutFilterName = keyof Omit<CloseoutFilters, 'q' | 'alert'>;
const FILTER_ROW_1: { name: CloseoutFilterName; label: string }[] = [
  { name: 'portfolio', label: 'Portfolio' },
  { name: 'region', label: 'Region' },
  { name: 'grantProgram', label: 'Grant Program' },
  { name: 'programOffice', label: 'Program Office' },
  { name: 'recipient', label: 'Recipient' },
];
const FILTER_ROW_2: { name: CloseoutFilterName; label: string }[] = [
  { name: 'gsModule', label: 'GMM/MGM' },
  { name: 'gms', label: 'GMS' },
  { name: 'gmo', label: 'GMO' },
  { name: 'po', label: 'PO' },
  { name: 'pao', label: 'PAO' },
];

const toOptions = (values: readonly string[] = []): GridFilterOption[] => values.map((v) => ({ value: v, label: v }));

export interface CloseoutAlertsReportProps {
  // The rows of the grid: the rows that match the search and the filters.
  rows: CloseoutAlertRow[];
  tiles: CloseoutTile[];
  paging: GridPaging;
  // The filter values in use (the defaults when absent).
  filters?: CloseoutFilters;
  // The choices of each filter box (by filter name).
  options?: Record<string, string[]>;
  // The page path the filter form submits to.
  path?: string;
  // AB#P-10, criterion 1 (FR-EXP-01): the Excel export link (keeps the search and the filters).
  exportHref?: string;
}

// AB#ST-025, criterion 1 (FR-UI-11): the Closeout report. Two columns: the "All Closeouts" card (about 73%) holds the filters and
// the grid; the "Closeout Alerts" card (about 26%) holds the three full-width tiles, each with its trend. Read-only; the values are
// rendered as React text (escaped). The filters are applied by the server (GET form), so the grid pages over the rows that match them.
export function CloseoutAlertsReport({ rows, tiles, paging, filters, options, path, exportHref }: CloseoutAlertsReportProps) {
  const shown = rows.slice(paging.win.start, paging.win.end);
  const action = path ?? '/reports/closeout-alerts';
  const values: CloseoutFilters = filters ?? {
    q: '', portfolio: '', region: '', grantProgram: '', programOffice: '', recipient: '',
    gsModule: '', gms: '', gmo: '', po: '', pao: '', alert: CLOSEOUT_TILES.map((t) => t.alert),
  };
  const renderFilter = ({ name, label }: { name: CloseoutFilterName; label: string }) => (
    <GridFilterSelect
      key={name}
      id={`closeout-filter-${name}`}
      name={name}
      label={label}
      selected={values[name]}
      options={toOptions(options?.[name])}
    />
  );
  return (
    <main>
      <h1>Closeout</h1>
      <div className="report-cols">
      <div className="report-main">
      <section className="card" aria-labelledby="closeout-grid-h">
        <h2 id="closeout-grid-h">All Closeouts</h2>
        {/* AB#ST-025, criterion 1 / AB#P-10, criteria 2-3: the search box, the filter boxes (row 1, then row 2 and ALERT) and the icons. */}
        <form method="get" action={action} aria-label="Closeout filters">
          <div className="filter-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <FilterSearchBox id="closeout-search" name="q" value={values.q} />
            {FILTER_ROW_1.map((f) => renderFilter(f))}
            {/* AB#P-10, criterion 1 (FR-EXP-01): Export, Saved filters and Refresh, after the first row's boxes. */}
            <FilterIconButtons
              idPrefix="closeout-alerts"
              exportHref={exportHref}
              exportLabel="Export closeout alerts to Excel"
              savedFiltersHref="/saved-filters"
              refreshHref={action}
            />
          </div>
          <div className="filter-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            {FILTER_ROW_2.map((f) => renderFilter(f))}
            {/* AB#ST-025, criterion 1 (spec): the ALERT box opens on the three closeout alerts. */}
            <GridFilterSelect
              id="closeout-filter-alert"
              name="alert"
              label="Alert"
              multiple
              selected={values.alert}
              options={toOptions(options?.alert ?? CLOSEOUT_TILES.map((t) => t.alert))}
            />
          </div>
          <button type="submit">Apply filters</button>{' '}
          <a id="closeout-alerts-clear" href={action}>Clear Filters</a>
        </form>
        {/* AB#ST-025, criterion 1: the grid columns of the spec. */}
        <table>
          <caption>Grants with a closeout alert</caption>
          <thead>
            <tr>
              <th scope="col">FAIN</th>
              <th scope="col">Alerts</th>
              <th scope="col">Recipient</th>
              <th scope="col">Budget Period</th>
              <th scope="col">Project Period</th>
              <th scope="col">Days Until Project Period End Date</th>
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
                <td>{orEmptyDash(r.alerts.join(', '))}</td>
                <td><ValueLink href={recipientDetailHref(r.recipient)} value={r.recipient} /></td>
                <td>
                  {r.budgetPeriodStart.trim() === '' && r.budgetPeriodEnd.trim() === ''
                    ? EMPTY_VALUE
                    : `${orEmptyDash(r.budgetPeriodStart)} to ${orEmptyDash(r.budgetPeriodEnd)}`}
                </td>
                <td>
                  {r.projectPeriodStart.trim() === '' && r.projectPeriodEnd.trim() === ''
                    ? EMPTY_VALUE
                    : `${orEmptyDash(r.projectPeriodStart)} to ${orEmptyDash(r.projectPeriodEnd)}`}
                </td>
                <td>{r.daysUntilEnd === null ? EMPTY_VALUE : String(r.daysUntilEnd)}</td>
                {/* AB#ST-025, criterion 1 (spec): the status shows in UPPERCASE. */}
                <td>{orEmptyDash(r.status.trim().toUpperCase())}</td>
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
        <Pager idPrefix="closeout-alerts" label="Closeout Alerts pages" total={rows.length} {...paging} />
      </section>
      </div>
      {/* AB#ST-025, criterion 1: the "Closeout Alerts" card on the right, with the three tiles stacked and their trends. */}
      <div className="report-side">
      <section className="card" aria-labelledby="closeout-alerts-h">
        <h2 id="closeout-alerts-h">Closeout Alerts</h2>
        <ul
          className="report-tiles"
          aria-label="Closeout alert totals"
          style={{ listStyle: 'none', paddingLeft: 0, flexDirection: 'column' }}
        >
          {/* AB#ST-025, criterion 1: exactly the three Closeout Alerts tiles, in spec order; a tile missing from `tiles` shows 0. */}
          {CLOSEOUT_TILES.map((spec) => {
            const tile = tiles.find((t) => t.label === spec.label) ?? { label: spec.label, today: 0, earlier: 0 };
            return (
              <li key={spec.label} style={{ flex: 'none' }}>
                <span className="tile-label">{tile.label}</span>{' '}
                <strong className="tile-count">{tile.today}</strong>
                <MetricTrendLine today={tile.today} earlier={tile.earlier} days={TREND_DAYS_DEFAULT} />
              </li>
            );
          })}
        </ul>
      </section>
      </div>
      </div>
    </main>
  );
}
