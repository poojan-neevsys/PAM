import { AlertCharts } from './AlertCharts';
import type { ChartItem } from './AlertCharts';
import { MultiFilterSelect } from './ContactsByGrant';
import { FilterIconButtons, FilterSearchBox } from './gridControls';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { AlertBadges, formatEtDateTime } from './PaymentRequestsQueue';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { paymentRequestDetailHref } from './RecordLinks';
import type { PaymentRequestAlertFilters, PaymentRequestAlertRow, PaymentRequestAlertTile, PaymentRequestAlertsTab } from './paymentRequestAlertsReport';

// AB#ST-009, criterion 1: the two tabs, in order.
const TABS: { tab: PaymentRequestAlertsTab; label: string }[] = [
  { tab: 'active', label: 'Active' },
  { tab: 'all', label: 'All' },
];

export interface PaymentRequestAlertsReportProps {
  rows: PaymentRequestAlertRow[];
  tiles: PaymentRequestAlertTile[];
  statusChart: ChartItem[];
  decisionChart: ChartItem[];
  tab: PaymentRequestAlertsTab;
  // The link of each tab (keeps the filters).
  tabHref: (tab: PaymentRequestAlertsTab) => string;
  filters: PaymentRequestAlertFilters;
  // The choices of each filter.
  options: {
    portfolio: string[];
    region: string[];
    grantProgram: string[];
    programOffice: string[];
    recipient: string[];
    gsModule: string[];
    status: string[];
    gms: string[];
    gmo: string[];
    alert: string[];
    decision: string[];
    decisionBy: string[];
  };
  paging: GridPaging;
  // The path the report is served on; the filter form submits to it.
  path: string;
  // AB#P-10, criterion 1 (FR-EXP-01): the Excel export link (keeps the tab, search and filters).
  exportHref?: string;
}

// AB#ST-009, criterion 2: a list of values, each linked on its own (FAIN to Grant Detail, recipient to Recipient Detail).
function ValueLinks({ values, hrefFor }: { values: string[]; hrefFor: (v: string) => string }) {
  if (values.length === 0) return <>{EMPTY_VALUE}</>;
  return (
    <>
      {values.map((v, i) => (
        <span key={`${i}-${v}`}>
          {i > 0 ? ', ' : ''}
          <a href={hrefFor(v)}>{v}</a>
        </span>
      ))}
    </>
  );
}

// AB#ST-009, FR-RPT-08 (criteria 1-4): the Payment Request Alerts report. Read-only; the values are rendered as React text (escaped).
export function PaymentRequestAlertsReport({
  rows, tiles, statusChart, decisionChart, tab, tabHref, filters, options, paging, path, exportHref,
}: PaymentRequestAlertsReportProps) {
  const shown = rows.slice(paging.win.start, paging.win.end);
  const archive = tab === 'all';
  return (
    <main>
      {/* AB#ST-029, criterion 1: the page is titled "Payment Requests" (docs/ui-reference/20-reports-payment-requests.md). */}
      <h1>Payment Requests</h1>
      {/* AB#ST-011, criterion 1 (00-shared.md Two-column page): the main card (about 73%) holds the grid; the summary stack (about 26%) holds the tiles and the two donuts. */}
      <div className="report-cols">
      <div className="report-main">
      <section className="card" aria-labelledby="pr-alerts-grid-h">
      <h2 id="pr-alerts-grid-h">All Payment Requests</h2>
      {/* AB#ST-029, criterion 1: the tabs are shown as ACTIVE and ALL (uppercase display; the labels stay Active and All in the text). */}
      <nav className="view-tabs" aria-label="Payment Request Alerts tabs" style={{ textTransform: 'uppercase' }}>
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
      {/* AB#ST-009, criterion 3: the Decision, Decision By and Decision On filters are shown on the All tab only. */}
      <form method="get" action={path} aria-label="Filters">
        <input type="hidden" name="tab" value={tab} />
        {/* AB#P-10, criteria 1-3 (screen 20): the Search box, PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE and the icons (row 1),
            then RECIPIENT, GMM/MGM, GMS, GMO and ALERT (row 2). */}
        <FilterSearchBox id="pr-alerts-q" name="q" value={filters.q ?? ''} />
        <MultiFilterSelect name="portfolio" label="Portfolio" selected={filters.portfolio} options={options.portfolio} />
        <MultiFilterSelect name="region" label="Region" selected={filters.region} options={options.region} />
        <MultiFilterSelect name="grantProgram" label="Grant Program" selected={filters.grantProgram} options={options.grantProgram} />
        <MultiFilterSelect name="programOffice" label="Program Office" selected={filters.programOffice} options={options.programOffice} />
        <FilterIconButtons idPrefix="payment-request-alerts" exportHref={exportHref} exportLabel="Export payment request alerts to Excel" />
        <MultiFilterSelect name="recipient" label="Recipient" selected={filters.recipient ?? []} options={options.recipient} />
        <MultiFilterSelect name="gsModule" label="GMM/MGM" selected={filters.gsModule} options={options.gsModule} />
        <MultiFilterSelect name="status" label="Status" selected={filters.status} options={options.status} />
        <MultiFilterSelect name="gms" label="GMS" selected={filters.gms} options={options.gms} />
        <MultiFilterSelect name="gmo" label="GMO" selected={filters.gmo} options={options.gmo} />
        <MultiFilterSelect name="alert" label="Alert" selected={filters.alert} options={options.alert} />
        {archive && (
          <>
            <MultiFilterSelect name="decision" label="Decision" selected={filters.decision} options={options.decision} />
            <MultiFilterSelect name="decisionBy" label="Decision By" selected={filters.decisionBy} options={options.decisionBy} />
            <p>
              <label htmlFor="pr-alerts-decision-on-from">Decision On From</label>{' '}
              <input id="pr-alerts-decision-on-from" type="date" name="decisionOnFrom" defaultValue={filters.decisionOnFrom} />
            </p>
            <p>
              <label htmlFor="pr-alerts-decision-on-to">Decision On To</label>{' '}
              <input id="pr-alerts-decision-on-to" type="date" name="decisionOnTo" defaultValue={filters.decisionOnTo} />
            </p>
          </>
        )}
        <button type="submit">Apply filters</button>{' '}
        <a id="payment-request-alerts-clear" href={`${path}?tab=${tab}`}>Clear Filters</a>
      </form>
      {/* AB#ST-009, criteria 2-3: one row per payment request, with the columns of the tab. */}
      <table>
        <caption>{archive ? 'All payment requests with alerts' : 'Active payment requests with alerts'}</caption>
        <thead>
          <tr>
            <th scope="col">Request ID</th>
            <th scope="col">Alerts</th>
            <th scope="col">FAIN</th>
            <th scope="col">Recipient</th>
            <th scope="col">Received Date</th>
            <th scope="col">Due Date</th>
            <th scope="col">Owner(s)</th>
            {archive && <th scope="col">Decision</th>}
            {archive && <th scope="col">Decision By</th>}
            {archive && <th scope="col">Decision On</th>}
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.id}>
              <td><a href={paymentRequestDetailHref(r.id)}>{r.requestId}</a></td>
              {/* AB#ST-009, criterion 4: the alert tags use the short names (PmtReq Needs Routing, Overdue, Due Soon, Pending). */}
              <td><AlertBadges alerts={r.alerts} /></td>
              <td><ValueLinks values={r.fains} hrefFor={(v) => `/grant-detail?fain=${encodeURIComponent(v)}`} /></td>
              <td><ValueLinks values={r.recipients} hrefFor={(v) => `/recipient-detail?name=${encodeURIComponent(v)}`} /></td>
              <td>{formatEtDateTime(r.receivedDate)}</td>
              <td>{formatEtDateTime(r.dueDate)}</td>
              <td>{orEmptyDash(r.owners)}</td>
              {archive && <td>{orEmptyDash(r.decision)}</td>}
              {archive && <td>{orEmptyDash(r.decisionBy)}</td>}
              {archive && <td>{formatEtDateTime(r.decisionOn)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {/* MSG-07 / ST-009, criterion 1: a grid with no rows shows "No items available". */}
      {shown.length === 0 && <NoItemsMessage />}
      {/* AB#ST-013, FR-GRID-03: paging controls and the count of the rows. */}
      <Pager idPrefix="payment-request-alerts" label="Payment Request Alerts pages" total={rows.length} {...paging} />
      </section>
      </div>
      {/* AB#ST-011, criterion 1: the summary stack (about 26%): the tiles (2x2) and the two donuts. */}
      {/* AB#ST-029, criterion 1: the right card is "Payment Requests Alerts"; the donuts follow it. */}
      <div className="report-side">
      <section className="card" aria-labelledby="pr-alerts-metrics-h">
        <h2 id="pr-alerts-metrics-h">Payment Requests Alerts</h2>
        <ul
          className="report-tiles"
          aria-label="Payment request alert totals"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(2, max-content)', gap: 8, listStyle: 'none', paddingLeft: 0 }}
        >
          {tiles.map((t) => (
            <li key={t.label}>
              <span className="tile-label">{t.label}</span>{' '}
              <strong className="tile-count">{t.count}</strong>
            </li>
          ))}
        </ul>
      </section>
      <AlertCharts title="Payment Requests Breakdown" idPrefix="pr-status" items={statusChart} />
      <AlertCharts title="Archived - Decision Breakdown" idPrefix="pr-decision" items={decisionChart} />
      </div>
      </div>
    </main>
  );
}
