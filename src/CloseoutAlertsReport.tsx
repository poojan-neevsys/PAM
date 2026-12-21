import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { MetricTrendLine } from './MetricTrend';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import { CLOSEOUT_TILES } from './closeoutAlerts';
import type { CloseoutAlertRow, CloseoutTile } from './closeoutAlerts';
import { TREND_DAYS_DEFAULT } from './metricTrends';
import { FilterIconButtons, FilterSearchBox, GridFilterSelect } from './gridControls';
import { FILTER_ROW_STYLE } from './ReportGridControls';
import { REPORT_GRIDS } from './reportGrid';

// AB#ST-025, criterion 1 (spec 16-reports-closeout.md): the filter boxes of the card, in the order of the spec.
// Row 1 holds the first five boxes, row 2 the rest (the ALERT box is last).
const FILTER_ROW_1 = ['Portfolio', 'Region', 'Grant Program', 'Program Office', 'Recipient'] as const;
const FILTER_ROW_2 = ['GMM/MGM', 'GMS', 'GMO', 'PO', 'PAO'] as const;

// Distinct, non-empty values of a list, sorted, for the choices of a filter box.
const choicesOf = (values: readonly string[]): string[] =>
  [...new Set(values.map((v) => v.trim()).filter((v) => v !== ''))].sort((a, b) => a.localeCompare(b));

// AB#ST-025, criterion 1 (spec): the ALERT box opens on the three closeout alerts.
const ALERT_CHOICES: string[] = CLOSEOUT_TILES.map((t) => t.alert);

export interface CloseoutAlertsReportProps {
  rows: CloseoutAlertRow[];
  tiles: CloseoutTile[];
  paging: GridPaging;
}

// AB#ST-025, criterion 1 (FR-UI-11): the Closeout report. Two columns: the "All Closeouts" card (about 73%) holds the filters and
// the grid; the "Closeout Alerts" card (about 26%) holds the three full-width tiles, each with its trend. Read-only; the values are
// rendered as React text (escaped).
// Assumption: the filter boxes show the choices found in the rows; their values are not yet applied to the grid.
export function CloseoutAlertsReport({ rows, tiles, paging }: CloseoutAlertsReportProps) {
  const shown = rows.slice(paging.win.start, paging.win.end);
  const choices: Record<(typeof FILTER_ROW_1 | typeof FILTER_ROW_2)[number] | 'Alert', string[]> = {
    Portfolio: [],
    Region: [],
    'Grant Program': [],
    'Program Office': [],
    Recipient: choicesOf(rows.map((r) => r.recipient)),
    'GMM/MGM': [],
    GMS: choicesOf(rows.flatMap((r) => r.people.GMS)),
    GMO: choicesOf(rows.flatMap((r) => r.people.GMO)),
    PO: choicesOf(rows.flatMap((r) => r.people.PO)),
    PAO: choicesOf(rows.flatMap((r) => r.people.PAO)),
    Alert: ALERT_CHOICES,
  };
  const filterId = (label: string) => `closeout-filter-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  // AB#PAM-12, criterion 1 and 3 (AC1, AC3): the shared filter boxes (GridFilterSelect); the ALERT box is a checklist that opens on
  // the closeout alerts (screen 16), and the other boxes open on Any.
  const renderFilter = (label: string) => (
    label === 'Alert' ? (
      <GridFilterSelect
        key={label}
        id={filterId(label)}
        name={filterId(label)}
        label={label}
        multiple
        options={choices.Alert.map((c) => ({ value: c, label: c }))}
        selected={ALERT_CHOICES}
      />
    ) : (
      <GridFilterSelect
        key={label}
        id={filterId(label)}
        name={filterId(label)}
        label={label}
        options={choices[label as keyof typeof choices].map((c) => ({ value: c, label: c }))}
        selected=""
      />
    )
  );
  return (
    <main>
      <h1>Closeout</h1>
      <div className="report-cols">
      <div className="report-main">
      <section className="card" aria-labelledby="closeout-grid-h">
        <h2 id="closeout-grid-h">All Closeouts</h2>
        {/* AB#PAM-12, criterion 1 and 2 (AC1, AC2): the filter rows use the shared row, search box and icon buttons (Export is omitted:
            this report has no export). */}
        <div role="group" aria-label="Closeout filters">
          <div className="pam-filter-row" style={FILTER_ROW_STYLE}>
            <FilterSearchBox id="closeout-search" value="" name="q" />
            {FILTER_ROW_1.map((label) => renderFilter(label))}
            <FilterIconButtons
              idPrefix={REPORT_GRIDS.closeout.key}
              exportLabel="Export Closeout to Excel"
              savedFiltersHref={`/saved-filters?grid=${encodeURIComponent(REPORT_GRIDS.closeout.key)}`}
              refreshHref={REPORT_GRIDS.closeout.path}
            />
          </div>
          <div className="pam-filter-row" style={FILTER_ROW_STYLE}>
            {FILTER_ROW_2.map((label) => renderFilter(label))}
            {renderFilter('Alert')}
          </div>
        </div>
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
                <strong className="tile-count">{Number(tile.today).toLocaleString('en-US')}</strong>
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
