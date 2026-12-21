import { AlertCharts } from './AlertCharts';
import type { ChartItem } from './AlertCharts';
import { MultiFilterSelect } from './ContactsByGrant';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import type { NccAlertFilters, NccAlertRow, NccAlertTab, NccAlertTile } from './nccAlerts';
import { AlertBadges } from './PaymentRequestsQueue';
import { ReportFilterForm, ReportSortTh, reportSortFrom, sortReportRows } from './ReportGridControls';
import type { ReportControls } from './ReportGridControls';
import { REPORT_GRIDS } from './reportGrid';

// AB#PAM-14, G-RPT-10 (AC9): the value each sortable column sorts by (the text the column shows).
const NCC_SORT_VALUES: Record<string, (r: NccAlertRow) => string | number> = {
  applicationNumber: (r) => String(r.applicationNumber ?? ''),
  alerts: (r) => r.alerts.join(', '),
  fain: (r) => String(r.fain ?? ''),
  recipient: (r) => String(r.recipient ?? ''),
  dateReceived: (r) => String(r.dateReceived ?? ''),
  daysSinceReceived: (r) => r.daysSinceReceived ?? -1,
  substatus: (r) => String(r.substatus ?? ''),
  status: (r) => String(r.status ?? ''),
  GMS: (r) => r.people.GMS.join(', '),
  GMO: (r) => r.people.GMO.join(', '),
  PO: (r) => r.people.PO.join(', '),
  PAO: (r) => r.people.PAO.join(', '),
};

// AB#ST-007, criterion 1: the two tabs, in order.
const TABS: { tab: NccAlertTab; label: string }[] = [
  { tab: 'active', label: 'Active' },
  { tab: 'all', label: 'All' },
];

export interface NccAlertsReportProps {
  rows: NccAlertRow[];
  tiles: NccAlertTile[];
  alertChart: ChartItem[];
  substatusChart: ChartItem[];
  tab: NccAlertTab;
  // The link of each tab (keeps the filters).
  tabHref: (tab: NccAlertTab) => string;
  filters: NccAlertFilters;
  // The choices of each filter.
  options: { alert: string[]; substatus: string[]; status: string[] };
  paging: GridPaging;
  // The path the report is served on; the filter form submits to it.
  path: string;
  // AB#PAM-10: the shared grid controls (keyword, export, saved filters) of this request.
  controls: ReportControls;
}

// AB#ST-027, FR-UI-13 (criterion 1): the NCC report. Read-only; the values are rendered as React text (escaped).
export function NccAlertsReport({
  rows, tiles, alertChart, substatusChart, tab, tabHref, filters, options, paging, path, controls,
}: NccAlertsReportProps) {
  // AB#PAM-14, G-RPT-10 (AC8, AC9): the grid sorts by Date Received, descending, unless the link names another column.
  const sortBase = controls.returnTo || path;
  const sort = reportSortFrom(sortBase, 'dateReceived', 'desc');
  const shown = sortReportRows(rows, sort, NCC_SORT_VALUES).slice(paging.win.start, paging.win.end);
  return (
    <main>
      <h1>Non-Competing Continuations (NCC)</h1>
      {/* AB#ST-027, criterion 1 (00-shared.md Two-column page): the card "All NCCs" (about 73%) on the left; the metrics tile and
          the two donuts stack on the right (about 26%). */}
      <div className="report-cols">
      <div className="report-main">
      <section className="card" aria-labelledby="ncc-grid-h">
      <h2 id="ncc-grid-h">All NCCs</h2>
      <nav className="view-tabs" aria-label="NCC tabs">
        {TABS.map((t) => (
          <a
            key={t.tab}
            href={tabHref(t.tab)}
            className={t.tab === tab ? 'active' : undefined}
            aria-current={t.tab === tab ? 'page' : undefined}
          >
            {t.label}
          </a>
        ))}
      </nav>
      {/* AB#ST-027, criterion 1: three filter rows. The Status filter is shown on the All tab only (AB#ST-007, criterion 3). */}
      {/* AB#PAM-10, FR-GRID-01 / FR-EXP-01 / FR-FLT-01 to FR-FLT-04: the shared grid controls; the three filter rows are its boxes. */}
      <ReportFilterForm
        gridKey={REPORT_GRIDS.ncc.key}
        gridName={REPORT_GRIDS.ncc.name}
        path={path}
        hidden={{ tab }}
        clearHref={`${path}?tab=${tab}`}
        controls={controls}
      >
        <div role="group" aria-label="Filter row 1" style={FILTER_ROW_STYLE}>
          <MultiFilterSelect name="alert" label="Alert" selected={filters.alert} options={options.alert} />
        </div>
        <div role="group" aria-label="Filter row 2" style={FILTER_ROW_STYLE}>
          <MultiFilterSelect name="substatus" label="Substatus" selected={filters.substatus} options={options.substatus} />
        </div>
        <div role="group" aria-label="Filter row 3" style={FILTER_ROW_STYLE}>
          {tab === 'all' && (
            <MultiFilterSelect name="status" label="Status" selected={filters.status} options={options.status} />
          )}
        </div>
      </ReportFilterForm>
      {/* AB#ST-007, criteria 2-3: one row per NCC, with the listed columns; Status only on the All tab. */}
      <table>
        <caption>{tab === 'all' ? 'All NCCs with NCC alerts' : 'Active NCCs with NCC alerts'}</caption>
        <thead>
          <tr>
            <ReportSortTh label="Application Number" sortKey="applicationNumber" sort={sort} base={sortBase} />
            <ReportSortTh label="Alerts" sortKey="alerts" sort={sort} base={sortBase} />
            <ReportSortTh label="FAIN" sortKey="fain" sort={sort} base={sortBase} />
            <ReportSortTh label="Recipient" sortKey="recipient" sort={sort} base={sortBase} />
            <ReportSortTh label="Date Received" sortKey="dateReceived" sort={sort} base={sortBase} />
            <ReportSortTh label="Days Since Received" sortKey="daysSinceReceived" sort={sort} base={sortBase} />
            <ReportSortTh label="Substatus" sortKey="substatus" sort={sort} base={sortBase} />
            {tab === 'all' && <ReportSortTh label="Status" sortKey="status" sort={sort} base={sortBase} />}
            <ReportSortTh label="GMS" sortKey="GMS" sort={sort} base={sortBase} />
            <ReportSortTh label="GMO" sortKey="GMO" sort={sort} base={sortBase} />
            <ReportSortTh label="PO" sortKey="PO" sort={sort} base={sortBase} />
            <ReportSortTh label="PAO" sortKey="PAO" sort={sort} base={sortBase} />
          </tr>
        </thead>
        <tbody>
          {shown.map((r, i) => (
            <tr key={`${r.grantId}-${r.applicationNumber}-${paging.win.start + i}`}>
              <td>{orEmptyDash(r.applicationNumber)}</td>
              {/* AB#PAM-14, G-RPT-04 (AC6, AC7): one BR-ALR-02 tag per alert, one per line. */}
              <td><AlertBadges alerts={r.alerts} all /></td>
              <td><ValueLink href={grantDetailHref(r.grantId)} value={r.fain} /></td>
              <td><ValueLink href={recipientDetailHref(r.recipient)} value={r.recipient} /></td>
              <td>{orEmptyDash(r.dateReceived)}</td>
              <td>{r.daysSinceReceived === null ? EMPTY_VALUE : String(r.daysSinceReceived)}</td>
              <td>{orEmptyDash(r.substatus)}</td>
              {tab === 'all' && <td>{orEmptyDash(r.status)}</td>}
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
      <Pager idPrefix="ncc-alerts" label="NCC Alerts pages" total={rows.length} {...paging} />
      </section>
      </div>
      {/* AB#ST-027, criterion 1: the summary stack on the right: the "NCCs Metrics" tile and the two donuts. */}
      <div className="report-side">
      <section className="card" aria-labelledby="ncc-metrics-h">
        <h2 id="ncc-metrics-h">NCCs Metrics</h2>
        <ul className="report-tiles" aria-label="NCC alert totals">
          {tiles.map((t) => (
            <li key={t.label}>
              <span className="tile-label">{t.label}</span>{' '}
              <strong className="tile-count">{`${t.percent}%`}</strong>{' '}
              <span className="tile-detail">{`(${Number(t.count).toLocaleString('en-US')} of ${Number(t.total).toLocaleString('en-US')} NCCs active)`}</span>
            </li>
          ))}
        </ul>
      </section>
      <AlertCharts title="NCC Alert Breakdown" idPrefix="ncc-alert" items={alertChart} />
      <AlertCharts title="NCC In-Progress Status Breakdown" idPrefix="ncc-status" items={substatusChart} />
      </div>
      </div>
    </main>
  );
}

// AB#ST-027, criterion 1: each filter row sits on its own line of the filter form.
const FILTER_ROW_STYLE = { display: 'flex', flexWrap: 'wrap' as const, alignItems: 'flex-end', gap: 16, width: '100%' };
