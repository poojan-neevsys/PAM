import { AlertCharts } from './AlertCharts';
import type { ChartItem } from './AlertCharts';
import { MultiFilterSelect } from './ContactsByGrant';
import { FilterIconButtons, FilterSearchBox } from './gridControls';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import type { NccAlertFilters, NccAlertRow, NccAlertTab, NccAlertTile } from './nccAlerts';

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
  // The choices of each filter box (by filter name).
  options: Record<string, string[]>;
  paging: GridPaging;
  // The path the report is served on; the filter form submits to it.
  path: string;
  // AB#P-10, criterion 1 (FR-EXP-01): the Excel export link (keeps the tab, search and filters).
  exportHref?: string;
}

// AB#P-10, criterion 3 (screen 18): the filter boxes of rows 1 to 3, in the order of the screen.
type NccFilterName = 'portfolio' | 'region' | 'grantProgram' | 'programOffice' | 'recipient' | 'gsModule' | 'gms' | 'gmo' | 'po' | 'pao' | 'alert' | 'substatus';
const NCC_FILTER_ROW_1: { name: NccFilterName; label: string }[] = [
  { name: 'portfolio', label: 'Portfolio' },
  { name: 'region', label: 'Region' },
  { name: 'grantProgram', label: 'Grant Program' },
  { name: 'programOffice', label: 'Program Office' },
];
const NCC_FILTER_ROW_2: { name: NccFilterName; label: string }[] = [
  { name: 'recipient', label: 'Recipient' },
  { name: 'gsModule', label: 'GMM/MGM' },
  { name: 'substatus', label: 'Substatus' },
  { name: 'gms', label: 'GMS' },
  { name: 'gmo', label: 'GMO' },
];
const NCC_FILTER_ROW_3: { name: NccFilterName; label: string }[] = [
  { name: 'po', label: 'PO' },
  { name: 'pao', label: 'PAO' },
  { name: 'alert', label: 'Alert' },
];

// AB#ST-027, FR-UI-13 (criterion 1): the NCC report. Read-only; the values are rendered as React text (escaped).
export function NccAlertsReport({
  rows, tiles, alertChart, substatusChart, tab, tabHref, filters, options, paging, path, exportHref,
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
      {/* AB#P-10, criteria 1-3 (screen 18): three filter rows. Row 1: the Search box, PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE and
          the icons. Row 2: RECIPIENT, GMM/MGM, SUBSTATUS, GMS, GMO. Row 3: PO, PAO, ALERT and, on the All tab, STATUS. The Status filter
          is shown on the All tab only (AB#ST-007, criterion 3). */}
      <form method="get" action={path} aria-label="Filters">
        <input type="hidden" name="tab" value={tab} />
        <div role="group" aria-label="Filter row 1" style={FILTER_ROW_STYLE}>
          <FilterSearchBox id="ncc-alerts-q" name="q" value={filters.q ?? ''} />
          {NCC_FILTER_ROW_1.map((f) => (
            <MultiFilterSelect key={f.name} name={f.name} label={f.label} selected={filters[f.name] ?? []} options={options[f.name] ?? []} />
          ))}
          <FilterIconButtons idPrefix="ncc-alerts" exportHref={exportHref} exportLabel="Export NCC alerts to Excel" />
        </div>
        <div role="group" aria-label="Filter row 2" style={FILTER_ROW_STYLE}>
          {NCC_FILTER_ROW_2.map((f) => (
            <MultiFilterSelect key={f.name} name={f.name} label={f.label} selected={filters[f.name] ?? []} options={options[f.name] ?? []} />
          ))}
        </div>
        <div role="group" aria-label="Filter row 3" style={FILTER_ROW_STYLE}>
          {NCC_FILTER_ROW_3.map((f) => (
            <MultiFilterSelect key={f.name} name={f.name} label={f.label} selected={filters[f.name] ?? []} options={options[f.name] ?? []} />
          ))}
          {tab === 'all' && (
            <MultiFilterSelect name="status" label="Status" selected={filters.status} options={options.status} />
          )}
          <button type="submit">Apply filters</button>{' '}
          <a id="ncc-alerts-clear" href={`${path}?tab=${tab}`}>Clear Filters</a>
        </div>
      </form>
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

// AB#ST-027, criterion 1: each filter row sits on its own line of the filter form.
const FILTER_ROW_STYLE = { display: 'flex', flexWrap: 'wrap' as const, alignItems: 'flex-end', gap: 16, width: '100%' };
