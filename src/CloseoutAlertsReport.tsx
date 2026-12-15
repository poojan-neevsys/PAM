import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { MetricTrendLine } from './MetricTrend';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import type { CloseoutAlertRow, CloseoutTile } from './closeoutAlerts';
import { TREND_DAYS_DEFAULT } from './metricTrends';

export interface CloseoutAlertsReportProps {
  rows: CloseoutAlertRow[];
  tiles: CloseoutTile[];
  paging: GridPaging;
}

// AB#ST-004, FR-RPT-03 (BR-ALR-21 to 23): the Closeout Alerts report. Read-only; the values are rendered as React text (escaped).
export function CloseoutAlertsReport({ rows, tiles, paging }: CloseoutAlertsReportProps) {
  const shown = rows.slice(paging.win.start, paging.win.end);
  return (
    <main>
      <h1>Closeout Alerts</h1>
      {/* AB#ST-004, criterion 1: the three tiles, each with its trend. */}
      <ul className="report-tiles" aria-label="Closeout alert totals">
        {tiles.map((tile) => (
          <li key={tile.label}>
            <span className="tile-label">{tile.label}</span>{' '}
            <strong className="tile-count">{tile.today}</strong>
            <MetricTrendLine today={tile.today} earlier={tile.earlier} days={TREND_DAYS_DEFAULT} />
          </li>
        ))}
      </ul>
      {/* AB#ST-004, criterion 2: the grid columns of the report. */}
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
      <Pager idPrefix="closeout-alerts" label="Closeout Alerts pages" total={rows.length} {...paging} />
    </main>
  );
}
