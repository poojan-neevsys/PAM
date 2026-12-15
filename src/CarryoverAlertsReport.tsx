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

export interface CarryoverAlertsReportProps {
  rows: CarryoverAlertRow[];
  tile: CarryoverTile;
  totals: CarryoverTotals;
  paging: GridPaging;
}

// AB#ST-003, FR-RPT-02 / BR-ALR-20: the Carryover Alerts report. Read-only; the values are rendered as React text (escaped).
export function CarryoverAlertsReport({ rows, tile, totals, paging }: CarryoverAlertsReportProps) {
  const shown = rows.slice(paging.win.start, paging.win.end);
  const percentText = totals.percent === null ? EMPTY_VALUE : `${totals.percent}% of authorized`;
  return (
    <main>
      <h1>Carryover Alerts</h1>
      {/* AB#ST-003, criterion 1: the tile with its trend, and the Remaining Amount total in $ and as % of authorized. */}
      <ul className="report-tiles" aria-label="Carryover alert totals">
        <li>
          <span className="tile-label">{TILE_LABEL}</span>{' '}
          <strong className="tile-count">{tile.today}</strong>
          <MetricTrendLine today={tile.today} earlier={tile.earlier} days={TREND_DAYS_DEFAULT} />
        </li>
        <li>
          <span className="tile-label">Remaining Amount</span>{' '}
          <strong className="tile-count">{formatUsd(totals.remaining)}</strong>{' '}
          <span className="tile-percent">{percentText}</span>
        </li>
      </ul>
      {/* AB#ST-003, criterion 2: the grid columns of the report. */}
      <table>
        <caption>{`Grants with the ${CARRYOVER_ALERT} alert`}</caption>
        <thead>
          <tr>
            <th scope="col">FAIN</th>
            <th scope="col">Alerts</th>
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
              <td>{orEmptyDash(r.alerts.join(', '))}</td>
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
      <Pager idPrefix="carryover-alerts" label="Carryover Alerts pages" total={rows.length} {...paging} />
    </main>
  );
}
