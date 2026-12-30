import type { ReactNode } from 'react';
import { MultiFilterSelect } from './ContactsByGrant';
import { DETAIL_ACTIONS_STYLE, DETAIL_HEADER_STYLE } from './contactsByGrant/panels';
import { orEmptyDash } from './emptyValue';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import { ASSIGNMENT_ALERT_FILTERS, programOfficeText } from './assignmentAlerts';
import type { AssignmentAlertFilters, AssignmentAlertGrant, AssignmentAlertTab, AssignmentAlertTile } from './assignmentAlerts';
import { AlertCharts } from './AlertCharts';
import type { ChartItem } from './AlertCharts';
import { AlertBadges } from './PaymentRequestsQueue';
import { ReportFilterForm, ReportSortTh, reportSortFrom, sortReportRows } from './ReportGridControls';
import type { ReportControls } from './ReportGridControls';
import { REPORT_GRIDS } from './reportGrid';

// AB#PAM-14, G-RPT-10 (AC8, AC9): the value each sortable column sorts by (the text the column shows).
const ASSIGNMENT_SORT_VALUES: Record<string, (g: AssignmentAlertGrant) => string> = {
  fain: (g) => String(g.fain ?? ''),
  alerts: (g) => g.alerts.join(', '),
  recipient: (g) => String(g.recipient ?? ''),
  grantProgram: (g) => String(g.grantProgram ?? ''),
  programOffice: (g) => programOfficeText(g.programOffice),
  gsModule: (g) => String(g.gsModule ?? ''),
  recipientState: (g) => String(g.recipientState ?? ''),
  GMS: (g) => g.people.GMS.join(', '),
  GMO: (g) => g.people.GMO.join(', '),
  PO: (g) => g.people.PO.join(', '),
  PAO: (g) => g.people.PAO.join(', '),
};

// AB#ST-025, AC1 (NFR-USE-03): the donut on this report charts the four per-type tiles (the Total and the combined tile would
// count the same grants twice).
const CHART_TILE_LABELS: readonly string[] = ['No GMO Assigned', 'No GMS Assigned', 'No PO', 'No PAO'];

// AB#R-58 (layout): the total tile (shown across the full card, with its percentage of the active grants).
const TOTAL_TILE_LABEL = 'Total Assignment Alerts';

// AB#R-58 (layout), criterion 1: the alert tiles in the order of the screen: the four per-type tiles, then the combined tile. The
// label is the text the screen shows; the tile counts are the same as before.
const TILE_ORDER: { label: string; display: string }[] = [
  { label: 'No GMS Assigned', display: 'No GMS Assigned' },
  { label: 'No GMO Assigned', display: 'No GMO Assigned' },
  { label: 'No PO', display: 'No PO Assigned' },
  { label: 'No PAO', display: 'No PAO Assigned' },
  { label: 'No GMO and GMS Assigned', display: 'No GMO and GMS Assigned' },
];

// AB#R-58 (layout), criterion 2: the filter boxes by row. Row 1 holds the search box (first), then Portfolio, Region and Grant Program,
// with the Export, Saved filters and Refresh icons at its end. Row 2: Program Office, Recipient, GMM/MGM, GMS. Row 3: GMO, PO, PAO, Alert.
const FILTER_ROWS: (keyof AssignmentAlertFilters)[][] = [
  ['portfolio', 'region', 'grantProgram'],
  ['programOffice', 'recipient', 'gsModule', 'gms'],
  ['gmo', 'po', 'pao', 'alert'],
];

// AB#FIX-07 / AB#R-58: the Assignment Alerts tabs, in order.
const TABS: { tab: AssignmentAlertTab; label: string }[] = [
  { tab: 'active', label: 'Active' },
  { tab: 'all', label: 'All' },
];

// AB#R-74, criteria 2-3: the bulk editor the report's button opens with the ticked grants (?grants=). Its route checks its own access.
export const ASSIGNMENT_EDITOR_PATH = '/grants/edit-assignments';
// AB#R-74, criterion 2: the form of the button; the ticked checkboxes of the grid belong to it through their form attribute.
export const ASSIGNMENT_EDIT_FORM_ID = 'assignment-edit-form';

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
  // AB#PAM-10: the shared grid controls (keyword, export, saved filters) of this request.
  controls: ReportControls;
  // AB#R-58 (layout): the number of active grants (not CLOSED), the base of the percentage under the total tile.
  activeGrantCount?: number;
}

// AB#ST-001, FR-RPT-01 / FR-GRID / FR-FLT: the Assignment Alerts report. Read-only, apart from the Edit Assignment link.
// AB#R-58 (layout): the report is the "Assignments" page: the grid card (about three quarters of the width) and the
// "Assignments Alerts" card with the totals and the donut.
export function AssignmentAlertsReport({ rows, tiles, tab, tabHref, filters, options, paging, path, editAssignmentEnabled = false, controls, activeGrantCount = 0 }: AssignmentAlertsReportProps) {
  // AB#PAM-14, G-RPT-10 (AC8, AC9): the grid sorts by FAIN, ascending, unless the link names another column.
  const sortBase = controls.returnTo || path;
  const sort = reportSortFrom(sortBase, 'fain', 'asc');
  const shown = sortReportRows(rows, sort, ASSIGNMENT_SORT_VALUES).slice(paging.win.start, paging.win.end);
  const chartItems: ChartItem[] = tiles
    .filter((t) => CHART_TILE_LABELS.includes(t.label))
    .map((t) => ({ label: t.label, value: t.count }));
  const totalTile = tiles.find((t) => t.label === TOTAL_TILE_LABEL);
  const totalCount = Number(totalTile?.count ?? 0);
  const percent = activeGrantCount > 0 ? Math.round((totalCount * 100) / activeGrantCount) : 0;
  // AB#R-58 (layout), criterion 2: one filter box per filter key, placed by FILTER_ROWS.
  const filterBoxes: Record<string, ReactNode> = Object.fromEntries(
    ASSIGNMENT_ALERT_FILTERS.map((f) => [
      f.name,
      <MultiFilterSelect
        key={f.name}
        name={f.name}
        label={f.label}
        selected={filters[f.name]}
        options={options[f.name] ?? []}
      />,
    ]),
  );
  return (
    <main>
      {/* AB#R-58 (layout): the title on the left, Edit Grantor Assignment at the top right (same switch as on Grant Detail).
          AB#R-74, criteria 1-3: the button submits the ticked MGM grants (checkboxes below) to the editor, and returns to this report. */}
      <div style={DETAIL_HEADER_STYLE}>
        <h1 style={{ margin: 0 }}>Assignments</h1>
        {editAssignmentEnabled && (
          <form id={ASSIGNMENT_EDIT_FORM_ID} method="get" action={ASSIGNMENT_EDITOR_PATH} style={DETAIL_ACTIONS_STYLE}>
            <input type="hidden" name="returnTo" value={sortBase} />
            <button type="submit" className="btn-outline btn-outline-brand">Edit Grantor Assignment</button>
          </form>
        )}
      </div>
      <div className="report-cols">
        <section className="card report-main" aria-labelledby="assignments-grid-heading">
          <h2 id="assignments-grid-heading">All Active Grants</h2>
          {/* AB#ST-001, FR-RPT-01: the ACTIVE and ALL tabs stay above the filters. */}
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
          {/* AB#PAM-10, FR-GRID-01 / FR-EXP-01 / FR-FLT-01 to FR-FLT-04: the shared grid controls (search, export, saved filters). */}
          <ReportFilterForm
            gridKey={REPORT_GRIDS.assignment.key}
            gridName={REPORT_GRIDS.assignment.name}
            path={path}
            hidden={{ tab }}
            clearHref={`${path}?tab=${tab}`}
            controls={controls}
            rows={FILTER_ROWS}
            boxes={filterBoxes}
          />
          <div style={{ overflowX: 'auto' }}>
          <table>
            <caption>{tab === 'all' ? 'All grants with assignment alerts' : 'Active grants with assignment alerts'}</caption>
            <thead>
              <tr>
                {/* AB#R-74, criterion 2: the checkbox column (MGM rows only) has no header cell; each checkbox has its own aria-label. */}
                <ReportSortTh label="FAIN" sortKey="fain" sort={sort} base={sortBase} />
                <ReportSortTh label="Alerts" sortKey="alerts" sort={sort} base={sortBase} />
                <ReportSortTh label="Recipient" sortKey="recipient" sort={sort} base={sortBase} />
                <ReportSortTh label="Grant Program" sortKey="grantProgram" sort={sort} base={sortBase} />
                <ReportSortTh label="Program Office" sortKey="programOffice" sort={sort} base={sortBase} />
                <ReportSortTh label="GMM/MGM" sortKey="gsModule" sort={sort} base={sortBase} />
                <ReportSortTh label="State/Territory" sortKey="recipientState" sort={sort} base={sortBase} />
                <ReportSortTh label="GMS" sortKey="GMS" sort={sort} base={sortBase} />
                <ReportSortTh label="GMO" sortKey="GMO" sort={sort} base={sortBase} />
                <ReportSortTh label="PO" sortKey="PO" sort={sort} base={sortBase} />
                <ReportSortTh label="PAO" sortKey="PAO" sort={sort} base={sortBase} />
                {/* AB#R-74, criterion 1 / AB#R-58: the Action column, with the Edit Assignment link of the MGM rows only. */}
                {editAssignmentEnabled && <th scope="col">Action</th>}
              </tr>
            </thead>
            <tbody>
              {shown.map((g) => (
                <tr key={g.id}>
                  {/* AB#R-74, criterion 2: a checkbox only on MGM rows (GMM rows have none). Sent with the button's form. */}
                  {editAssignmentEnabled && (
                    <td>
                      {canEditAssignment(g.gsModule) && (
                        <input type="checkbox" name="grants" value={g.id} form={ASSIGNMENT_EDIT_FORM_ID} aria-label={`Select FAIN ${g.fain}`} />
                      )}
                    </td>
                  )}
                  <td><ValueLink href={grantDetailHref(g.id)} value={g.fain} /></td>
                  {/* AB#PAM-14, G-RPT-04 (AC6, AC7): one BR-ALR-02 tag per alert, one per line. AB#R-58, criterion 3: only the four assignment alerts. */}
                  <td><AlertBadges alerts={g.alerts} all /></td>
                  <td><ValueLink href={recipientDetailHref(g.recipient)} value={g.recipient} /></td>
                  <td>{orEmptyDash(g.grantProgram)}</td>
                  <td>{orEmptyDash(programOfficeText(g.programOffice))}</td>
                  <td>{orEmptyDash(g.gsModule)}</td>
                  <td>{orEmptyDash(g.recipientState ?? '')}</td>
                  <td>{orEmptyDash(g.people.GMS.join(', '))}</td>
                  <td>{orEmptyDash(g.people.GMO.join(', '))}</td>
                  <td>{orEmptyDash(g.people.PO.join(', '))}</td>
                  <td>{orEmptyDash(g.people.PAO.join(', '))}</td>
                  {/* AB#R-74, criteria 2-4: the link opens the editor with this MGM grant ticked; GMM rows have no action. */}
                  {editAssignmentEnabled && (
                    <td>
                      {canEditAssignment(g.gsModule) && (
                        <a href={`${ASSIGNMENT_EDITOR_PATH}?grants=${g.id}&returnTo=${encodeURIComponent(sortBase)}`}>Edit Assignment</a>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          {/* MSG-07 / ST-009, criterion 1: a grid with no rows shows "No items available". */}
          {shown.length === 0 && <NoItemsMessage />}
          {/* AB#ST-013, FR-GRID-03: paging controls and the count of the rows. */}
          <Pager idPrefix="assignment-alerts" label="Assignment Alerts pages" total={rows.length} {...paging} />
        </section>
        <section className="card report-side" aria-labelledby="assignments-alerts-heading">
          <h2 id="assignments-alerts-heading">Assignments Alerts</h2>
          <ul className="report-tiles" aria-label="Assignment alert totals" style={{ listStyle: 'none', padding: 0, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.5rem' }}>
            {/* AB#R-58 (layout): the total across the full card, with its percentage of the active grants. */}
            <li style={{ gridColumn: '1 / -1' }}>
              <span className="tile-label">Total Active Grants with Assignment Alerts</span>{' '}
              <strong className="tile-count">{totalCount.toLocaleString('en-US')}</strong>
              <p className="tile-detail" style={{ margin: 0 }}>{percent}% of Active Grants</p>
            </li>
            {TILE_ORDER.map(({ label, display }) => {
              const t = tiles.find((x) => x.label === label);
              return (
                <li key={label}>
                  <span className="tile-label">{display}</span>{' '}
                  <strong className="tile-count">{Number(t?.count ?? 0).toLocaleString('en-US')}</strong>
                </li>
              );
            })}
          </ul>
          {/* AB#ST-025, AC1 (NFR-USE-03): donut chart of the alert types on the report, as on Home. */}
          <AlertCharts items={chartItems} title="Assignment Alerts by Type" idPrefix="assignment-chart" />
        </section>
      </div>
    </main>
  );
}
