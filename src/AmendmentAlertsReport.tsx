import type { ReactNode } from 'react';
import { AlertCharts, ChartInfoNote } from './AlertCharts';
import type { ChartItem } from './AlertCharts';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { formatDisplayDate, formatDisplayDateTime } from './displayFormat';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import type { AmendmentAlertRow, AmendmentTab, AmendmentTile } from './amendmentAlerts';
import { AlertBadges } from './PaymentRequestsQueue';
import { GridFilterSelect } from './gridControls';
import { ReportFilterForm, ReportSortTh, reportSortFrom, sortReportRows } from './ReportGridControls';
import type { ReportControls } from './ReportGridControls';
import { REPORT_GRIDS } from './reportGrid';

// AB#PAM-14, G-RPT-10 (AC8, AC9): the value each sortable column sorts by (the text the column shows).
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

// AB#PAM-14, G-RPT-22 (AC3): the zone name of the US Eastern time (EST or EDT, by the date).
const EASTERN_ZONE = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'short' });

// AB#PAM-14, G-RPT-22 (AC3): the Date Received as "12/15/2026 9:52 AM EST" (date, time and zone). A date-only value shows the date alone.
// A value that is missing or not a date shows the empty dash of the shared date format.
export function formatReceivedDate(value: string): string {
  const t = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return formatDisplayDate(t);
  // A date-time without a zone is read as UTC, the same as the shared display format.
  const withZone = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(t) ? `${t}Z` : t;
  const d = new Date(withZone);
  if (t === '' || isNaN(d.getTime())) return formatDisplayDateTime(t);
  const zone = EASTERN_ZONE.formatToParts(d).find((p) => p.type === 'timeZoneName')?.value ?? '';
  return `${formatDisplayDateTime(d)} ${zone}`.trim();
}

// AB#ST-006, criterion 3: the two tabs, in order.
const TABS: { tab: AmendmentTab; label: string }[] = [
  { tab: 'active', label: 'Active' },
  { tab: 'all', label: 'All' },
];

// AB#PAM-14, G-RPT-17 (AC4-AC5): the filter boxes of the card, row by row, in the order of the spec (row one starts with the
// keyword search). The Status box (All tab only) is added to the last row.
const FILTER_ROWS: string[][] = [
  ['portfolio', 'region'],
  ['grantProgram', 'programOffice', 'recipient'],
  ['gsModule', 'paaType', 'substatus'],
  ['gms', 'gmo', 'po'],
  ['pao', 'alert'],
];

// The label of each filter box (drawn uppercase by the filter box style).
const FILTER_LABELS: Record<string, string> = {
  portfolio: 'Portfolio',
  region: 'Region',
  grantProgram: 'Grant Program',
  programOffice: 'Program Office',
  recipient: 'Recipient',
  gsModule: 'GMM/MGM',
  paaType: 'PAA Type',
  substatus: 'Substatus',
  gms: 'GMS',
  gmo: 'GMO',
  po: 'PO',
  pao: 'PAO',
  alert: 'Alert',
  status: 'Status',
};

export interface AmendmentAlertsReportProps {
  rows: AmendmentAlertRow[];
  tiles: AmendmentTile[];
  alertChart: ChartItem[];
  substatusChart: ChartItem[];
  tab: AmendmentTab;
  // The link of each tab (keeps the filters).
  tabHref: (tab: AmendmentTab) => string;
  // The values picked in each filter box, by the box's name.
  selected: Record<string, string[]>;
  // The choices of each filter box, by the box's name.
  options: Record<string, string[]>;
  paging: GridPaging;
  // The path the report is served on; the filter form submits to it.
  path: string;
  // AB#PAM-10: the shared grid controls (keyword, export, saved filters) of this request.
  controls: ReportControls;
}

// AB#ST-006, FR-RPT-05 (criteria 1-4): the Amendments (PAA) Alerts report. Read-only; the values are rendered as React text (escaped).
// AB#PAM-14, G-RPT-15 (AC2): two columns; the "All Amendments (PAA)" card (about 73%) holds the tabs, filters and grid, and the right
// stack (about 26%) holds the Metrics card and the two breakdown cards.
export function AmendmentAlertsReport({
  rows, tiles, alertChart, substatusChart, tab, tabHref, selected, options, paging, path, controls,
}: AmendmentAlertsReportProps) {
  // AB#PAM-14, G-RPT-10 (AC8, AC9): the grid sorts by Date Received, descending, unless the link names another column.
  const sortBase = controls.returnTo || path;
  const sort = reportSortFrom(sortBase, 'dateReceived', 'desc');
  const shown = sortReportRows(rows, sort, PAA_SORT_VALUES).slice(paging.win.start, paging.win.end);
  // AB#PAM-14, G-RPT-17 (AC4-AC6): the filter boxes of each row; Status is shown on the All tab only.
  const rowKeys: string[][] = tab === 'all' ? [...FILTER_ROWS.slice(0, 4), [...FILTER_ROWS[4], 'status']] : FILTER_ROWS;
  const boxes: Record<string, ReactNode> = {};
  for (const key of rowKeys.flat()) {
    boxes[key] = (
      <GridFilterSelect
        id={`amendment-filter-${key.toLowerCase()}`}
        name={key}
        label={FILTER_LABELS[key] ?? key}
        multiple
        options={(options[key] ?? []).map((v) => ({ value: v, label: v }))}
        selected={selected[key] ?? []}
      />
    );
  }
  return (
    <main>
      {/* AB#PAM-14, G-RPT-14 (AC1): the page title. */}
      <h1>Amendment Alerts (PAA)</h1>
      {/* AB#PAM-24, R-79 criterion 3 (AC3): the info icon and the hover sentence under the title. */}
      <ChartInfoNote />
      <div className="report-cols">
      <div className="report-main">
      {/* AB#PAM-14, G-RPT-15 (AC2): the left card, with the tabs, the filters and the grid. */}
      <section className="card" aria-labelledby="paa-grid-h">
        <h2 id="paa-grid-h">All Amendments (PAA)</h2>
        {/* AB#PAM-14, G-RPT-16 (AC3): the grid tabs sit inside the card, with a rule under them. */}
        <nav className="view-tabs" aria-label="Amendment Alerts tabs" style={{ borderBottom: '1px solid #D4D4D4', marginBottom: 8 }}>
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
        {/* AB#PAM-10, FR-GRID-01 / FR-EXP-01 / FR-FLT-01 to FR-FLT-04: the shared grid controls (search, export, saved filters).
            An empty hidden Substatus and Alert value let an empty selection clear the default. */}
        <ReportFilterForm
          gridKey={REPORT_GRIDS.amendment.key}
          gridName={REPORT_GRIDS.amendment.name}
          path={path}
          hidden={{ tab, substatus: '', alert: '' }}
          clearHref={`${path}?tab=${tab}&substatus=&alert=`}
          controls={controls}
          rows={rowKeys}
          boxes={boxes}
        />
        {/* AB#ST-006, criterion 2: one row per amendment, with the listed columns. */}
        <table>
          <caption>{tab === 'all' ? 'All amendments with PAA alerts' : 'Active amendments with PAA alerts'}</caption>
          <thead>
            <tr>
              <ReportSortTh label="Application Number" sortKey="applicationNumber" sort={sort} base={sortBase} />
              <ReportSortTh label="Alerts" sortKey="alerts" sort={sort} base={sortBase} />
              <ReportSortTh label="FAIN" sortKey="fain" sort={sort} base={sortBase} />
              <ReportSortTh label="PAA Type" sortKey="paaType" sort={sort} base={sortBase} />
              <ReportSortTh label="Recipient" sortKey="recipient" sort={sort} base={sortBase} />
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
                <td>{orEmptyDash(r.paaType)}</td>
                <td><ValueLink href={recipientDetailHref(r.recipient)} value={r.recipient} /></td>
                {/* AB#PAM-14, G-RPT-22 (AC3): the Date Received with its time and zone when the value has a time. */}
                <td>{formatReceivedDate(r.dateReceived)}</td>
                <td>{r.daysSinceReceived === null ? EMPTY_VALUE : String(r.daysSinceReceived)}</td>
                {/* AB#PAM-14, G-RPT-23 (AC4): the Substatus on the right side of the column, uppercase, wrapping. */}
                <td style={{ textAlign: 'right', textTransform: 'uppercase', whiteSpace: 'normal' }}>{orEmptyDash(r.substatus)}</td>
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
      </section>
      </div>
      {/* AB#PAM-14, G-RPT-15 (AC2): the right stack, the Metrics card and the two breakdown cards. */}
      <div className="report-side">
      <section className="card" aria-labelledby="paa-metrics-h">
        <h2 id="paa-metrics-h">Amendments (PAA) Metrics</h2>
        <ul
          className="report-tiles"
          aria-label="Amendment alert totals"
          style={{ listStyle: 'none', paddingLeft: 0, flexDirection: 'column' }}
        >
          {tiles.map((t) => (
            <li key={t.label} style={{ flex: 'none' }}>
              <span className="tile-label">{t.label}</span>{' '}
              <strong className="tile-count">{Number(t.count).toLocaleString('en-US')}</strong>
              {/* AB#PAM-14, G-RPT-25 (AC6): the share line, small, italic and grey. */}
              {t.share !== undefined && (
                <div className="tile-share" style={{ fontSize: '0.85em', fontStyle: 'italic', color: '#6B6B6B' }}>{t.share}</div>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section className="card" aria-label="Amendments (PAA) Alert Breakdown">
        <AlertCharts title="Amendments (PAA) Alert Breakdown" idPrefix="paa-alert" items={alertChart} />
      </section>
      <section className="card" aria-label="Amendments (PAA) In-Progress Status Breakdown">
        <AlertCharts title="Amendments (PAA) In-Progress Status Breakdown" idPrefix="paa-status" items={substatusChart} />
      </section>
      </div>
      </div>
    </main>
  );
}
