import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { formatUsd } from './financialSummary';
import { MetricTrendLine } from './MetricTrend';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import { CARRYOVER_ALERT } from './carryoverAlerts';
import type { CarryoverAlertRow, CarryoverTile, CarryoverTotals } from './carryoverAlerts';
import { TREND_DAYS_DEFAULT } from './metricTrends';

const TILE_LABEL = 'Grants with Available Carryover';

// AB#ST-024, criterion 1 (spec 15-reports-carryover.md): the filter boxes of the card, in the order of the spec.
// Row 1 holds the first five boxes, row 2 the rest (the ALERT box is last).
const FILTER_ROW_1 = ['Portfolio', 'Region', 'Grant Program', 'Program Office', 'Recipient'] as const;
const FILTER_ROW_2 = ['GMM/MGM', 'GMS', 'GMO', 'PO', 'PAO'] as const;

const FILTER_STYLE = { margin: 0 } as const;

// Distinct, non-empty values of a list, sorted, for the choices of a filter box.
const choicesOf = (values: readonly string[]): string[] =>
  [...new Set(values.map((v) => v.trim()).filter((v) => v !== ''))].sort((a, b) => a.localeCompare(b));

export interface CarryoverAlertsReportProps {
  rows: CarryoverAlertRow[];
  tile: CarryoverTile;
  // The Remaining Amount total is not shown in the spec layout; the data shape is kept for the page loader.
  totals: CarryoverTotals;
  paging: GridPaging;
}

// AB#ST-024, criterion 1 (FR-UI-10): the Carryover report. Two columns: the "All Carryovers" card (about 73%) holds the filters and
// the grid; the "Carryover Alerts" card (about 26%) holds the one full-width tile. Read-only; the values are rendered as React text (escaped).
// Assumption: the filter boxes show the choices found in the rows; their values are not yet applied to the grid.
export function CarryoverAlertsReport({ rows, tile, paging }: CarryoverAlertsReportProps) {
  const shown = rows.slice(paging.win.start, paging.win.end);
  const choices: Record<(typeof FILTER_ROW_1 | typeof FILTER_ROW_2)[number] | 'Alert', string[]> = {
    Portfolio: [],
    Region: [],
    'Grant Program': [],
    'Program Office': [],
    Recipient: choicesOf(rows.map((r) => r.recipient)),
    'GMM/MGM': choicesOf(rows.map((r) => r.gsModule)),
    GMS: choicesOf(rows.flatMap((r) => r.people.GMS)),
    GMO: choicesOf(rows.flatMap((r) => r.people.GMO)),
    PO: choicesOf(rows.flatMap((r) => r.people.PO)),
    PAO: choicesOf(rows.flatMap((r) => r.people.PAO)),
    Alert: [CARRYOVER_ALERT],
  };
  const filterId = (label: string) => `carryover-filter-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const renderFilter = (label: string) => (
    <p key={label} style={FILTER_STYLE}>
      <label htmlFor={filterId(label)}>{label}</label>{' '}
      {/* AB#ST-024, criterion 1 (screen 15): the ALERT box opens on "Carryover Available"; the other boxes open on Any. */}
      <select id={filterId(label)} name={filterId(label)} defaultValue={label === 'Alert' ? CARRYOVER_ALERT : ''}>
        <option value="">Any</option>
        {choices[label as keyof typeof choices].map((c) => (
          <option key={c} value={c}>{c}</option>
        ))}
      </select>
    </p>
  );
  return (
    <main>
      <h1>Carryover</h1>
      <div className="report-cols">
      <div className="report-main">
      <section className="card" aria-labelledby="carryover-grid-h">
        <h2 id="carryover-grid-h">All Carryovers</h2>
        {/* AB#ST-024, criterion 1: the filters of the card, row 1 then row 2 (the Search box, then Export, Saved filters, Refresh). */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }} role="group" aria-label="Carryover filters">
          <p style={FILTER_STYLE}>
            <label htmlFor="carryover-search">Search</label>{' '}
            <input id="carryover-search" type="search" name="q" placeholder="Search using keywords" />{' '}
            <button type="button">Search</button>
          </p>
          {FILTER_ROW_1.map((label) => renderFilter(label))}
          <p style={{ ...FILTER_STYLE, display: 'flex', gap: 4 }}>
            <button type="button" aria-label="Export">Export</button>{' '}
            <button type="button" aria-label="Saved filters">Saved filters</button>{' '}
            <button type="button" aria-label="Refresh">Refresh</button>
          </p>
          {FILTER_ROW_2.map((label) => renderFilter(label))}
          {renderFilter('Alert')}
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
          <li>
            <span className="tile-label">{TILE_LABEL}</span>{' '}
            <strong className="tile-count">{tile.today}</strong>
            <MetricTrendLine today={tile.today} earlier={tile.earlier} days={TREND_DAYS_DEFAULT} />
          </li>
        </ul>
      </section>
      </div>
      </div>
    </main>
  );
}
