import { AlertCharts } from './AlertCharts';
import type { ChartItem } from './AlertCharts';
import { MultiFilterSelect } from './ContactsByGrant';
import { FilterIconButtons, FilterSearchBox } from './gridControls';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import type { AmendmentAlertFilters, AmendmentAlertRow, AmendmentTab, AmendmentTile } from './amendmentAlerts';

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
  // AB#P-10, criterion 1 (FR-EXP-01): the Excel export link (keeps the tab, search and filters).
  exportHref?: string;
}

// AB#ST-006, FR-RPT-05 (criteria 1-4): the Amendments (PAA) Alerts report. Read-only; the values are rendered as React text (escaped).
export function AmendmentAlertsReport({
  rows, tiles, alertChart, substatusChart, tab, tabHref, filters, options, paging, path, exportHref,
}: AmendmentAlertsReportProps) {
  const shown = rows.slice(paging.win.start, paging.win.end);
  return (
    <main>
      <h1>Amendment (PAA) Alerts</h1>
      {/* AB#ST-006, criterion 1: the section with the two tiles and the two charts. */}
      <section aria-labelledby="paa-metrics-h">
        <h2 id="paa-metrics-h">Amendments (PAA) Metrics</h2>
        <ul className="report-tiles" aria-label="Amendment alert totals">
          {tiles.map((t) => (
            <li key={t.label}>
              <span className="tile-label">{t.label}</span>{' '}
              <strong className="tile-count">{t.count}</strong>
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
      <form method="get" action={path} aria-label="Filters">
        <input type="hidden" name="tab" value={tab} />
        <input type="hidden" name="substatus" value="" />
        {/* AB#P-10, criterion 2 (FR-GRID-01): the keyword search. */}
        <FilterSearchBox id="amendment-alerts-q" name="q" value={filters.q ?? ''} />
        <MultiFilterSelect name="paaType" label="PAA Type" selected={filters.paaType} options={options.paaType} />
        <MultiFilterSelect name="substatus" label="Substatus" selected={filters.substatus} options={options.substatus} />
        {tab === 'all' && (
          <MultiFilterSelect name="status" label="Status" selected={filters.status} options={options.status} />
        )}
        <MultiFilterSelect name="alert" label="Alert" selected={filters.alert} options={options.alert} />
        <button type="submit">Apply filters</button>{' '}
        <a id="amendment-alerts-clear" href={`${path}?tab=${tab}`}>Clear Filters</a>
        {/* AB#P-10, criterion 1 (FR-EXP-01): the Excel export of the rows the grid matches. */}
        <FilterIconButtons idPrefix="amendment-alerts" exportHref={exportHref} exportLabel="Export amendment alerts to Excel" />
      </form>
      {/* AB#ST-006, criterion 2: one row per amendment, with the listed columns. */}
      <table>
        <caption>{tab === 'all' ? 'All amendments with PAA alerts' : 'Active amendments with PAA alerts'}</caption>
        <thead>
          <tr>
            <th scope="col">Application Number</th>
            <th scope="col">Alerts</th>
            <th scope="col">FAIN</th>
            <th scope="col">Recipient</th>
            <th scope="col">PAA Type</th>
            <th scope="col">Date Received</th>
            <th scope="col">Days Since Received</th>
            <th scope="col">Substatus</th>
            <th scope="col">GMS</th>
            <th scope="col">GMO</th>
            <th scope="col">PO</th>
            <th scope="col">PAO</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r, i) => (
            <tr key={`${r.grantId}-${r.applicationNumber}-${paging.win.start + i}`}>
              <td>{orEmptyDash(r.applicationNumber)}</td>
              <td>{orEmptyDash(r.alerts.join(', '))}</td>
              <td><ValueLink href={grantDetailHref(r.grantId)} value={r.fain} /></td>
              <td><ValueLink href={recipientDetailHref(r.recipient)} value={r.recipient} /></td>
              <td>{orEmptyDash(r.paaType)}</td>
              <td>{orEmptyDash(r.dateReceived)}</td>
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
