import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { formatUsd } from './financialSummary';
import { MetricTrendLine } from './MetricTrend';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import { CARRYOVER_ALERT, carryoverFilterName } from './carryoverAlerts';
import { carryoverTotals } from './carryoverAlerts';
import type { CarryoverAlertRow, CarryoverFilterKey, CarryoverFilters, CarryoverTile, CarryoverTotals } from './carryoverAlerts';
import { TREND_DAYS_DEFAULT } from './metricTrends';
import { GridFilterSelect } from './gridControls';
import { ReportFilterForm } from './ReportGridControls';
import type { ReportControls } from './ReportGridControls';
import { REPORT_GRIDS } from './reportGrid';

const TILE_LABEL = 'Grants with Available Carryover';

// AB#ST-024, criterion 1 (spec 15-reports-carryover.md): the filter boxes of the card, in the order of the spec.
// Row 1 holds the first five boxes, row 2 the rest (the ALERT box is last).
const FILTER_ROW_1 = ['Portfolio', 'Region', 'Grant Program', 'Program Office', 'Recipient'] as const;
const FILTER_ROW_2 = ['GMM/MGM', 'GMS', 'GMO', 'PO', 'PAO'] as const;

// Distinct, non-empty values of a list, sorted, for the choices of a filter box.
const choicesOf = (values: readonly string[]): string[] =>
  [...new Set(values.map((v) => v.trim()).filter((v) => v !== ''))].sort((a, b) => a.localeCompare(b));

export interface CarryoverAlertsReportProps {
  // The rows of the grid (the filters and the keyword applied).
  rows: CarryoverAlertRow[];
  // The rows the filter boxes take their choices from (every Carryover row, so a choice stays listed once picked); defaults to rows.
  choiceRows?: CarryoverAlertRow[];
  // The selected value of each filter box; a box with no value shows Any (the ALERT box shows Carryover Available).
  filters?: CarryoverFilters;
  tile: CarryoverTile;
  // AB#PAM-12, criterion 2 (AC2): the totals of the rows (the current filters). When not given, they are taken from the rows.
  totals?: CarryoverTotals;
  paging: GridPaging;
  // AB#PAM-10: the shared grid controls (keyword, export, saved filters) of this request.
  controls: ReportControls;
}

// AB#ST-024, criterion 1 (FR-UI-10): the Carryover report. Two columns: the "All Carryovers" card (about 73%) holds the filters and
// the grid; the "Carryover Alerts" card (about 26%) holds the one full-width tile. Read-only; the values are rendered as React text (escaped).
// AB#PAM-10, FR-FLT-01 (AC2, AC3): the filter boxes' values are applied to the rows by the route (filterCarryoverRows).
export function CarryoverAlertsReport({ rows, choiceRows, filters = {}, tile, totals, paging, controls }: CarryoverAlertsReportProps) {
  const shown = rows.slice(paging.win.start, paging.win.end);
  // AB#PAM-12, criterion 2 (AC2): the Total Remaining Amount is the sum over every row of the current filters (not only this page).
  const remainingTotal = (totals ?? carryoverTotals(rows)).remaining;
  const src = choiceRows ?? rows;
  const choices: Record<(typeof FILTER_ROW_1 | typeof FILTER_ROW_2)[number] | 'Alert', string[]> = {
    Portfolio: choicesOf(src.map((r) => r.portfolio)),
    Region: choicesOf(src.map((r) => r.region)),
    'Grant Program': choicesOf(src.map((r) => r.grantProgram)),
    'Program Office': choicesOf(src.map((r) => r.programOffice)),
    Recipient: choicesOf(src.map((r) => r.recipient)),
    'GMM/MGM': choicesOf(src.map((r) => r.gsModule)),
    GMS: choicesOf(src.flatMap((r) => r.people.GMS)),
    GMO: choicesOf(src.flatMap((r) => r.people.GMO)),
    PO: choicesOf(src.flatMap((r) => r.people.PO)),
    PAO: choicesOf(src.flatMap((r) => r.people.PAO)),
    Alert: [CARRYOVER_ALERT],
  };
  const keyOf: Record<string, CarryoverFilterKey> = {
    Portfolio: 'portfolio', Region: 'region', 'Grant Program': 'grantProgram', 'Program Office': 'programOffice',
    Recipient: 'recipient', 'GMM/MGM': 'gsModule', GMS: 'gms', GMO: 'gmo', PO: 'po', PAO: 'pao', Alert: 'alert',
  };
  // AB#PAM-12, criterion 1 and 3 (AC1, AC3): each filter is the shared filter box (GridFilterSelect), same as the other reports.
  // AB#ST-024, criterion 1 (screen 15): the ALERT box opens on "Carryover Available"; the other boxes open on Any.
  const renderFilter = (label: string) => {
    const selected = filters[keyOf[label]];
    return (
      <GridFilterSelect
        key={label}
        id={carryoverFilterName(label)}
        name={carryoverFilterName(label)}
        label={label}
        options={choices[label as keyof typeof choices].map((c) => ({ value: c, label: c }))}
        selected={selected ?? (label === 'Alert' ? CARRYOVER_ALERT : '')}
      />
    );
  };
  return (
    <main>
      {/* AB#PAM-12, criterion 4 (AC4): the page title equals its menu label. */}<h1>Carryover Alerts</h1>
      <div className="report-cols">
      <div className="report-main">
      <section className="card" aria-labelledby="carryover-grid-h">
        <h2 id="carryover-grid-h">All Carryovers</h2>
        {/* AB#ST-024, criterion 1: the filters of the card, row 1 then row 2 (the Search box, then Export, Saved filters, Refresh). */}
        {/* AB#PAM-10, FR-GRID-01 / FR-EXP-01 / FR-FLT-01 to FR-FLT-04: the shared grid controls (search, export, saved filters). */}
        <div role="group" aria-label="Carryover filters">
          <ReportFilterForm
            gridKey={REPORT_GRIDS.carryover.key}
            gridName={REPORT_GRIDS.carryover.name}
            path={REPORT_GRIDS.carryover.path}
            clearHref={REPORT_GRIDS.carryover.path}
            controls={controls}
          >
            {FILTER_ROW_1.map((label) => renderFilter(label))}
            {FILTER_ROW_2.map((label) => renderFilter(label))}
            {renderFilter('Alert')}
          </ReportFilterForm>
        </div>
        {/* AB#ST-024, criterion 1: the grid columns of the spec (no Alerts column on this layout). */}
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
      {/* AB#ST-024, criterion 1: the "Carryover Alerts" card on the right, with one full-width tile and its trend. */}
      <div className="report-side">
      <section className="card" aria-labelledby="carryover-alerts-h">
        <h2 id="carryover-alerts-h">Carryover Alerts</h2>
        <ul className="report-tiles" aria-label="Carryover alert totals" style={{ listStyle: 'none', paddingLeft: 0 }}>
          {/* AB#PAM-12, criterion 2 (AC2): the total remaining amount for the current filters, full width above the other tile. */}
          <li className="tile-total">
            <span className="tile-label">Total Remaining Amount</span>{' '}
            <strong className="tile-count">{formatUsd(remainingTotal)}</strong>
          </li>
          <li>
            <span className="tile-label">{TILE_LABEL}</span>{' '}
            <strong className="tile-count">{Number(tile.today).toLocaleString('en-US')}</strong>
            <MetricTrendLine today={tile.today} earlier={tile.earlier} days={TREND_DAYS_DEFAULT} />
          </li>
        </ul>
      </section>
      </div>
      </div>
    </main>
  );
}
