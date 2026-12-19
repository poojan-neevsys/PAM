import { AlertCharts } from './AlertCharts';
import type { ChartItem } from './AlertCharts';
import { MultiFilterSelect } from './ContactsByGrant';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import type { NccAlertFilters, NccAlertRow, NccAlertTab, NccAlertTile } from './nccAlerts';
import { ReportFilterForm } from './ReportGridControls';
import type { ReportControls } from './ReportGridControls';
import { REPORT_GRIDS } from './reportGrid';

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
  // The choices of each filter box, from the reference lists and people (see reportChoices); Substatus and Status are the report's own.
  options: Record<string, string[]>;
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
  const shown = rows.slice(paging.win.start, paging.win.end);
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
      {/* AB#PAM-10, FR-GRID-01 / FR-EXP-01 / FR-FLT-01 to FR-FLT-04: the shared grid controls; the filter boxes are its children. */}
      {/* AB#PAM-10, FR-FLT-01 (AC1): the boxes in the order of the screen 18: Portfolio, Region, Grant Program, Program Office, Recipient,
          GMM/MGM, Substatus, GMS, GMO, PO, PAO, Alert. The Status box is on the All tab only (AB#ST-007, criterion 3). */}
      <ReportFilterForm
        gridKey={REPORT_GRIDS.ncc.key}
        gridName={REPORT_GRIDS.ncc.name}
        path={path}
        hidden={{ tab }}
        clearHref={`${path}?tab=${tab}`}
        controls={controls}
      >
        <MultiFilterSelect name="portfolio" label="Portfolio" selected={filters.portfolio ?? []} options={options.portfolio ?? []} />
        <MultiFilterSelect name="region" label="Region" selected={filters.region ?? []} options={options.region ?? []} />
        <MultiFilterSelect name="grantProgram" label="Grant Program" selected={filters.grantProgram ?? []} options={options.grantProgram ?? []} />
        <MultiFilterSelect name="programOffice" label="Program Office" selected={filters.programOffice ?? []} options={options.programOffice ?? []} />
        <MultiFilterSelect name="recipient" label="Recipient" selected={filters.recipient ?? []} options={options.recipient ?? []} />
        <MultiFilterSelect name="gsModule" label="GMM/MGM" selected={filters.gsModule ?? []} options={options.gsModule ?? []} />
        <MultiFilterSelect name="substatus" label="Substatus" selected={filters.substatus} options={options.substatus ?? []} />
        <MultiFilterSelect name="gms" label="GMS" selected={filters.gms ?? []} options={options.gms ?? []} />
        <MultiFilterSelect name="gmo" label="GMO" selected={filters.gmo ?? []} options={options.gmo ?? []} />
        <MultiFilterSelect name="po" label="PO" selected={filters.po ?? []} options={options.po ?? []} />
        <MultiFilterSelect name="pao" label="PAO" selected={filters.pao ?? []} options={options.pao ?? []} />
        <MultiFilterSelect name="alert" label="Alert" selected={filters.alert} options={options.alert ?? []} />
        {tab === 'all' && (
          <MultiFilterSelect name="status" label="Status" selected={filters.status} options={options.status ?? []} />
        )}
      </ReportFilterForm>
      {/* AB#ST-007, criteria 2-3: one row per NCC, with the listed columns; Status only on the All tab. */}
      <table>
        <caption>{tab === 'all' ? 'All NCCs with NCC alerts' : 'Active NCCs with NCC alerts'}</caption>
        <thead>
          <tr>
            <th scope="col">Application Number</th>
            <th scope="col">Alerts</th>
            <th scope="col">FAIN</th>
            <th scope="col">Recipient</th>
            <th scope="col">Date Received</th>
            <th scope="col">Days Since Received</th>
            <th scope="col">Substatus</th>
            {tab === 'all' && <th scope="col">Status</th>}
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
              <span className="tile-detail">{`(${t.count} of ${t.total} NCCs active)`}</span>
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
