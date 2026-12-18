import { MultiFilterSelect } from './ContactsByGrant';
import { FilterIconButtons, FilterSearchBox } from './gridControls';
import { orEmptyDash } from './emptyValue';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import { ASSIGNMENT_ALERT_FILTERS } from './assignmentAlerts';
import type { AssignmentAlertFilters, AssignmentAlertGrant, AssignmentAlertTab, AssignmentAlertTile } from './assignmentAlerts';
import { AlertCharts } from './AlertCharts';
import type { ChartItem } from './AlertCharts';

// AB#ST-025, AC1 (NFR-USE-03): the donut on this report charts the four per-type tiles (the Total and the combined tile would
// count the same grants twice).
const CHART_TILE_LABELS: readonly string[] = ['No GMO Assigned', 'No GMS Assigned', 'No PO', 'No PAO'];

// AB#ST-001, FR-RPT-01: the two tabs, in order.
const TABS: { tab: AssignmentAlertTab; label: string }[] = [
  { tab: 'active', label: 'Active' },
  { tab: 'all', label: 'All' },
];

// AB#ST-001, FR-RPT-01 (action): Edit Assignment (FR-ASG-01) for a grant. The Edit Assignment page checks its own access.
export const editAssignmentHref = (grantId: number): string => `/grants/${grantId}/edit-assignment`;

// AB#ST-001, FR-RPT-01 criterion 4 / FR-ASG-01 (PERM-16): the server opens Edit Assignment only for MGM grants and refuses
// the rest. So the action is offered only on MGM rows; a non-MGM row shows no action, so no row leads to a refusal.
export const canEditAssignment = (gsModule: string | null | undefined): boolean =>
  (gsModule ?? '').trim().toUpperCase() === 'MGM';

export interface AssignmentAlertsReportProps {
  rows: AssignmentAlertGrant[];
  tiles: AssignmentAlertTile[];
  tab: AssignmentAlertTab;
  // The link of each tab (keeps the filters).
  tabHref: (tab: AssignmentAlertTab) => string;
  filters: AssignmentAlertFilters;
  // The choices of each filter (by filter name).
  options: Record<string, string[]>;
  paging: GridPaging;
  // The path the report is served on; the filter form submits to it.
  path: string;
  // AB#FIX-07, criterion 1 (FR-ASG-00): pam.feature.assignmentEdit. The Edit Assignment action is shown only when the switch is on;
  // the server answers 404 to Edit Assignment while it is off, so no row may link there.
  editAssignmentEnabled?: boolean;
  // AB#P-10, criterion 1 (FR-EXP-01): the Excel export link (keeps the tab, search and filters).
  exportHref?: string;
}

// AB#ST-001, FR-RPT-01 / FR-GRID / FR-FLT: the Assignment Alerts report. Read-only, apart from the Edit Assignment link.
export function AssignmentAlertsReport({ rows, tiles, tab, tabHref, filters, options, paging, path, editAssignmentEnabled = false, exportHref }: AssignmentAlertsReportProps) {
  const shown = rows.slice(paging.win.start, paging.win.end);
  const chartItems: ChartItem[] = tiles
    .filter((t) => CHART_TILE_LABELS.includes(t.label))
    .map((t) => ({ label: t.label, value: t.count }));
  return (
    <main>
      <h1>Assignment Alerts</h1>
      <ul className="report-tiles" aria-label="Assignment alert totals">
        {tiles.map((t) => (
          <li key={t.label}>
            <span className="tile-label">{t.label}</span>{' '}
            <strong className="tile-count">{t.count}</strong>
          </li>
        ))}
      </ul>
      {/* AB#ST-025, AC1 (NFR-USE-03): donut chart of the alert types on the report, as on Home. */}
      <AlertCharts items={chartItems} title="Assignment Alerts by Type" idPrefix="assignment-chart" />
      <nav className="view-tabs" aria-label="Assignment Alerts tabs">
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
      <form method="get" action={path} aria-label="Filters">
        <input type="hidden" name="tab" value={tab} />
        {/* AB#P-10, criterion 2 (FR-GRID-01): the keyword search. */}
        <FilterSearchBox id="assignment-alerts-q" name="q" value={filters.q ?? ''} />
        {ASSIGNMENT_ALERT_FILTERS.map((f) => (
          <MultiFilterSelect
            key={f.name}
            name={f.name}
            label={f.label}
            selected={filters[f.name]}
            options={options[f.name] ?? []}
          />
        ))}
        <button type="submit">Apply filters</button>{' '}
        <a id="assignment-alerts-clear" href={`${path}?tab=${tab}`}>Clear Filters</a>
        {/* AB#P-10, criterion 1 (FR-EXP-01): the Excel export of the rows the grid matches. */}
        <FilterIconButtons idPrefix="assignment-alerts" exportHref={exportHref} exportLabel="Export assignment alerts to Excel" />
      </form>
      <table>
        <caption>{tab === 'all' ? 'All grants with assignment alerts' : 'Active grants with assignment alerts'}</caption>
        <thead>
          <tr>
            <th scope="col">FAIN</th>
            <th scope="col">Alerts</th>
            <th scope="col">Recipient</th>
            <th scope="col">Grant Program</th>
            <th scope="col">GMM/MGM</th>
            <th scope="col">GMS</th>
            <th scope="col">GMO</th>
            <th scope="col">PO</th>
            <th scope="col">PAO</th>
            <th scope="col">Action</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((g) => (
            <tr key={g.id}>
              <td><ValueLink href={grantDetailHref(g.id)} value={g.fain} /></td>
              <td>{orEmptyDash(g.alerts.join(', '))}</td>
              <td><ValueLink href={recipientDetailHref(g.recipient)} value={g.recipient} /></td>
              <td>{orEmptyDash(g.grantProgram)}</td>
              <td>{orEmptyDash(g.gsModule)}</td>
              <td>{orEmptyDash(g.people.GMS.join(', '))}</td>
              <td>{orEmptyDash(g.people.GMO.join(', '))}</td>
              <td>{orEmptyDash(g.people.PO.join(', '))}</td>
              <td>{orEmptyDash(g.people.PAO.join(', '))}</td>
              <td>{editAssignmentEnabled && canEditAssignment(g.gsModule) && <a href={editAssignmentHref(g.id)}>Edit Assignment<span className="visually-hidden"> for {g.fain}</span></a>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* MSG-07 / ST-009, criterion 1: a grid with no rows shows "No items available". */}
      {shown.length === 0 && <NoItemsMessage />}
      {/* AB#ST-013, FR-GRID-03: paging controls and the count of the rows. */}
      <Pager idPrefix="assignment-alerts" label="Assignment Alerts pages" total={rows.length} {...paging} />
    </main>
  );
}
