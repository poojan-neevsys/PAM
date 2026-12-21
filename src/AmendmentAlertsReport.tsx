import { AlertCharts } from './AlertCharts';
import type { ChartItem } from './AlertCharts';
import { MultiFilterSelect } from './ContactsByGrant';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { formatDisplayDate } from './displayFormat';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import type { AmendmentAlertFilters, AmendmentAlertRow, AmendmentTab, AmendmentTile } from './amendmentAlerts';
import { AlertBadges } from './PaymentRequestsQueue';
import { ReportFilterForm, ReportSortTh, reportSortFrom, sortReportRows } from './ReportGridControls';
import type { ReportControls } from './ReportGridControls';
import { REPORT_GRIDS } from './reportGrid';

// AB#PAM-14, G-RPT-10 (AC9): the value each sortable column sorts by (the text the column shows).
const PAA_SORT_VALUES: Record<string, (r: AmendmentAlertRow) => string | number> = {
  applicationNumber: (r) => String(r.applicationNumber ?? ''),
  alerts: (r) => r.alerts.join(', '),
  fain: (r) => String(r.fain ?? ''),
  recipient: (r) => String(r.recipient ?? ''),
  paaType: (r) => String(r.paaType ?? ''),
  dateReceived: (r) => String(r.dateReceived ?? ''),
  daysSinceReceived: (r) => r.daysSinceReceived ?? '',
  substatus: (r) => String(r.substatus ?? ''),
  GMS: (r) => r.people.GMS.join(', '),
  GMO: (r) => r.people.GMO.join(', '),
  PO: (r) => r.people.PO.join(', '),
  PAO: (r) => r.people.PAO.join(', '),
};

// AB#ST-006, criterion 3: the two tabs, in order.
const TABS: { tab: AmendmentTab; label: string }[] = [
  { tab: 'active', label: 'Active' },
  { tab: 'all', label: 'All' },
];

export interface AmendmentAlertsReportProps {
  rows: AmendmentAlertRow[];
  tiles: AmendmentTile[];
  alertChart: ChartItem[];
  substatusChart: ChartItem[];
  tab: AmendmentTab;
  // The link of each tab (keeps the filters).
  tabHref: (tab: AmendmentTab) => string;
  filters: AmendmentAlertFilters;
  // The choices of each filter.
  options: { paaType: string[]; substatus: string[]; status: string[]; alert: string[] };
  paging: GridPaging;
  // The path the report is served on; the filter form submits to it.
  path: string;
  // AB#PAM-10: the shared grid controls (keyword, export, saved filters) of this request.
  controls: ReportControls;
}

// AB#ST-006, FR-RPT-05 (criteria 1-4): the Amendments (PAA) Alerts report. Read-only; the values are rendered as React text (escaped).
export function AmendmentAlertsReport({
  rows, tiles, alertChart, substatusChart, tab, tabHref, filters, options, paging, path, controls,
}: AmendmentAlertsReportProps) {
  // AB#PAM-14, G-RPT-10 (AC8, AC9): the grid sorts by Date Received, descending, unless the link names another column.
  const sortBase = controls.returnTo || path;
  const sort = reportSortFrom(sortBase, 'dateReceived', 'desc');
  const shown = sortReportRows(rows, sort, PAA_SORT_VALUES).slice(paging.win.start, paging.win.end);
  return (
    <main>
      {/* AB#PAM-12, criterion 4: the page title equals its menu label. */}
      <h1>Amendment Alerts</h1>
      {/* AB#ST-006, criterion 1: the section with the two tiles and the two charts. */}
      {/* AB#PAM-14, G-RPT-01 (AC2): the metrics are their own white card on the grey page. */}
      <section className="card" aria-labelledby="paa-metrics-h">
        <h2 id="paa-metrics-h">Amendments (PAA) Metrics</h2>
        <ul className="report-tiles" aria-label="Amendment alert totals">
          {tiles.map((t) => (
            <li key={t.label}>
              <span className="tile-label">{t.label}</span>{' '}
              <strong className="tile-count">{Number(t.count).toLocaleString('en-US')}</strong>
            </li>
          ))}
        </ul>
        <AlertCharts title="PAA Alert Breakdown" idPrefix="paa-alert" items={alertChart} />
        <AlertCharts title="PAA In-Progress Status Breakdown" idPrefix="paa-status" items={substatusChart} />
      </section>
      <nav className="view-tabs" aria-label="Amendment Alerts tabs">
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
      {/* AB#ST-006, criterion 3: the Status filter is shown on the All tab only. An empty hidden Substatus value lets an
          empty selection clear the default substatus. */}
      {/* AB#PAM-10, FR-GRID-01 / FR-EXP-01 / FR-FLT-01 to FR-FLT-04: the shared grid controls (search, export, saved filters). */}
      <ReportFilterForm
        gridKey={REPORT_GRIDS.amendment.key}
        gridName={REPORT_GRIDS.amendment.name}
        path={path}
        hidden={{ tab, substatus: '' }}
        clearHref={`${path}?tab=${tab}`}
        controls={controls}
      >
        <MultiFilterSelect name="paaType" label="PAA Type" selected={filters.paaType} options={options.paaType} />
        <MultiFilterSelect name="substatus" label="Substatus" selected={filters.substatus} options={options.substatus} />
        {tab === 'all' && (
          <MultiFilterSelect name="status" label="Status" selected={filters.status} options={options.status} />
        )}
        <MultiFilterSelect name="alert" label="Alert" selected={filters.alert} options={options.alert} />
      </ReportFilterForm>
      {/* AB#ST-006, criterion 2: one row per amendment, with the listed columns. */}
      <table>
        <caption>{tab === 'all' ? 'All amendments with PAA alerts' : 'Active amendments with PAA alerts'}</caption>
        <thead>
          <tr>
            <ReportSortTh label="Application Number" sortKey="applicationNumber" sort={sort} base={sortBase} />
            <ReportSortTh label="Alerts" sortKey="alerts" sort={sort} base={sortBase} />
            <ReportSortTh label="FAIN" sortKey="fain" sort={sort} base={sortBase} />
            <ReportSortTh label="Recipient" sortKey="recipient" sort={sort} base={sortBase} />
            <ReportSortTh label="PAA Type" sortKey="paaType" sort={sort} base={sortBase} />
            <ReportSortTh label="Date Received" sortKey="dateReceived" sort={sort} base={sortBase} />
            <ReportSortTh label="Days Since Received" sortKey="daysSinceReceived" sort={sort} base={sortBase} />
            <ReportSortTh label="Substatus" sortKey="substatus" sort={sort} base={sortBase} />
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
              <td>{orEmptyDash(r.paaType)}</td>
              <td>{formatDisplayDate(r.dateReceived)}</td>
              <td>{r.daysSinceReceived === null ? EMPTY_VALUE : String(r.daysSinceReceived)}</td>
              <td>{orEmptyDash(r.substatus)}</td>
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
      <Pager idPrefix="amendment-alerts" label="Amendment Alerts pages" total={rows.length} {...paging} />
    </main>
  );
}
