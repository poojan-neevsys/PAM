import type { ReactNode } from 'react';
import { MultiFilterSelect } from './ContactsByGrant';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { MetricTrendLine } from './MetricTrend';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import { CLOSEOUT_FILTER_FIELDS, CLOSEOUT_TILES } from './closeoutAlerts';
import type { CloseoutAlertRow, CloseoutFilters, CloseoutTile } from './closeoutAlerts';
import { TREND_DAYS_DEFAULT } from './metricTrends';
import { ReportFilterForm, ReportSortTh, reportSortFrom, sortReportRows } from './ReportGridControls';
import type { ReportControls, ReportSort } from './ReportGridControls';
import { REPORT_GRIDS } from './reportGrid';
import { AlertBadges } from './PaymentRequestsQueue';
import { formatDisplayPeriod } from './displayFormat';

// AB#PAM-14, G-RPT-10 (AC8, AC9): the value each sortable column sorts by (the text the column shows).
const CLOSEOUT_SORT_VALUES: Record<string, (r: CloseoutAlertRow) => string | number> = {
  fain: (r) => String(r.fain ?? ''),
  alerts: (r) => r.alerts.join(', '),
  recipient: (r) => String(r.recipient ?? ''),
  budgetPeriod: (r) => String(r.budgetPeriodStart ?? ''),
  projectPeriod: (r) => String(r.projectPeriodStart ?? ''),
  daysUntilEnd: (r) => r.daysUntilEnd ?? '',
  status: (r) => String(r.status ?? ''),
  GMS: (r) => r.people.GMS.join(', '),
  GMO: (r) => r.people.GMO.join(', '),
  PO: (r) => r.people.PO.join(', '),
  PAO: (r) => r.people.PAO.join(', '),
};

// AB#PAM-14, U-11.1 (AC4, AC5): the filter boxes of the card. Row 1 holds the first five boxes (Portfolio to Recipient) after the
// search box; row 2 holds GMM/MGM to ALERT. The Export, Saved filters and Refresh icons sit at the end of row 1.
const FILTER_ROWS: string[][] = [
  CLOSEOUT_FILTER_FIELDS.slice(0, 5).map((f) => f.key),
  CLOSEOUT_FILTER_FIELDS.slice(5).map((f) => f.key),
];

export interface CloseoutAlertsReportProps {
  rows: CloseoutAlertRow[];
  tiles: CloseoutTile[];
  // The selected values of each filter box (by filter key); the ALERT box shows the three closeout alerts when none is selected.
  filters: CloseoutFilters;
  // The choices of each filter box (by filter key).
  options: Record<string, string[]>;
  paging: GridPaging;
  // The path the report is served on; the filter form submits to it.
  path: string;
  // AB#PAM-10: the shared grid controls (keyword, export, saved filters) of this request.
  controls: ReportControls;
}

// AB#ST-025, criterion 1 (FR-UI-11): the Closeout report. Two columns: the "All Closeouts" card (about 73%) holds the filters and
// the grid; the "Closeout Alerts" card (about 26%) holds the three full-width tiles, each with its trend. The rows are the filtered
// rows; the values are rendered as React text (escaped).
// AB#PAM-14, U-11.1 (AC3): the filter boxes narrow the grid (the route applies them); the keyword search and saved filters are the
// shared grid controls.
export function CloseoutAlertsReport({ rows, tiles, filters, options, paging, path, controls }: CloseoutAlertsReportProps) {
  // AB#PAM-14, G-RPT-10 (AC8, AC9): the grid sorts by FAIN, ascending, unless the link names another column.
  const sortBase = controls.returnTo || path;
  const sort: ReportSort = reportSortFrom(sortBase, 'fain', 'asc');
  const shown = sortReportRows(rows, sort, CLOSEOUT_SORT_VALUES).slice(paging.win.start, paging.win.end);
  const boxes: Record<string, ReactNode> = {};
  for (const f of CLOSEOUT_FILTER_FIELDS) {
    boxes[f.key] = (
      <MultiFilterSelect
        key={f.key}
        name={f.key}
        label={f.label}
        selected={filters[f.key] ?? []}
        options={options[f.key] ?? []}
      />
    );
  }
  return (
    <main>
      <h1>Closeout</h1>
      <div className="report-cols">
      <div className="report-main">
      <section className="card" aria-labelledby="closeout-grid-h">
        <h2 id="closeout-grid-h">All Closeouts</h2>
        {/* AB#PAM-14, U-11.1 (AC3-AC5): the filters are in a form, row 1 then row 2, with the search box and the shared icon buttons. */}
        {/* AB#PAM-10, FR-GRID-01 / FR-EXP-01 / FR-FLT-01 to FR-FLT-04: the shared grid controls (search, export, saved filters). */}
        <div role="group" aria-label="Closeout filters">
          <ReportFilterForm
            gridKey={REPORT_GRIDS.closeout.key}
            gridName={REPORT_GRIDS.closeout.name}
            path={path}
            clearHref={path}
            controls={controls}
            rows={FILTER_ROWS}
            boxes={boxes}
          />
        </div>
        {/* AB#ST-025, criterion 1: the grid columns of the spec. */}
        <table>
          <caption>Grants with a closeout alert</caption>
          <thead>
            <tr>
              <ReportSortTh label="FAIN" sortKey="fain" sort={sort} base={sortBase} />
              <ReportSortTh label="Alerts" sortKey="alerts" sort={sort} base={sortBase} />
              <ReportSortTh label="Recipient" sortKey="recipient" sort={sort} base={sortBase} />
              <ReportSortTh label="Budget Period" sortKey="budgetPeriod" sort={sort} base={sortBase} />
              <ReportSortTh label="Project Period" sortKey="projectPeriod" sort={sort} base={sortBase} />
              <ReportSortTh label="Days Until Project Period End Date" sortKey="daysUntilEnd" sort={sort} base={sortBase} />
              <ReportSortTh label="Status" sortKey="status" sort={sort} base={sortBase} />
              <ReportSortTh label="GMS" sortKey="GMS" sort={sort} base={sortBase} />
              <ReportSortTh label="GMO" sortKey="GMO" sort={sort} base={sortBase} />
              <ReportSortTh label="PO" sortKey="PO" sort={sort} base={sortBase} />
              <ReportSortTh label="PAO" sortKey="PAO" sort={sort} base={sortBase} />
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.grantId}>
                <td><ValueLink href={grantDetailHref(r.grantId)} value={r.fain} /></td>
                {/* AB#PAM-14, G-RPT-04 (AC6, AC7): one BR-ALR-02 tag per alert, one per line. */}
                <td><AlertBadges alerts={r.alerts} all /></td>
                <td><ValueLink href={recipientDetailHref(r.recipient)} value={r.recipient} /></td>
                {/* AB#PAM-14, G-RPT-11 (AC10): periods as M/D/YYYY-M/D/YYYY. */}
                <td>{formatDisplayPeriod(r.budgetPeriodStart, r.budgetPeriodEnd)}</td>
                <td>{formatDisplayPeriod(r.projectPeriodStart, r.projectPeriodEnd)}</td>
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
            const tile = tiles.find((t) => t.label === spec.label) ?? { label: spec.label, today: 0, earlier: null };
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
