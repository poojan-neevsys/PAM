import type { ComponentProps, ReactNode } from 'react';
import { GRANT_ROLES, GRANT_STATUS_DEFAULTS, RECIPIENT_CONTACT_ROLES, filterValues, grantRoleLabel, parseRoles, sortAssignments } from './contactStore';
import type { Assignment, FfrReportView, GrantContactRow, GrantFilters, GrantNoteRecord, GrantRole, GrantRow } from './contactStore';
import { isAssignmentEditEnabled, isContactEditEnabled } from './featureFlags';
import { EmailLink } from './EmailLink';
import { ContactLink, grantDetailHref } from './RecordLinks';
import { formatStoredDate } from './dataFreshness';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { NoItemsMessage, Pager, pageParams } from './Pager';
import type { GridPaging } from './Pager';
import { GRANT_GRID_OPTIONAL_COLUMNS, defaultGridColumnKeys } from './gridColumns';
import { FilterIconButtons, FilterSearchBox, GridFilterSelect } from './gridControls';
// Type-only imports are erased at run time. The components that draw the alerts, cards, tiles and rail are passed in
// through GrantViewRenderers (see server.ts), so this module loads with the grid and filter code only.
import type { PaymentRequestAlertCardItem } from './PaymentRequestDetail';
import type { GrantMetricTileData } from './grantMetricTiles';
import type { GrantRailData, GrantSummaryData } from './GrantDetailRightRail';
import type { PostAwardAmendmentRow } from './postAwardAmendments';
import type { NccRow } from './ncc';
import type { GrantHistoryView } from './GrantHistory';
import type { ObligationPeriodChart } from './ObligationPeriodChart';
import type { ObligationKey } from './grantObligationPeriod';
import type { FinancialSummaryProps } from './FinancialSummaryView';
import type { FinancialFilter, PmsFinancialLine } from './financialSummary';

// AB#ST-010, AC1 / AB#ST-004: render functions for the pieces of the grant views drawn by other modules.
export interface GrantViewRenderers {
  // The Alerts cell of a grant (alert badges).
  alerts?: (alerts: string[]) => ReactNode;
  // The payment request alert cards at the top of Grant Detail.
  paymentAlerts?: (items: PaymentRequestAlertCardItem[]) => ReactNode;
  // The metric tiles of the Grants page.
  metricTiles?: (tiles: GrantMetricTileData) => ReactNode;
  // The Grant Detail right rail.
  rail?: (rail: GrantRailData, assignments: Assignment[]) => ReactNode;
  // AB#ST-022, criteria 1-3 (FR-GDP-11): the History tab of Grant Detail.
  history?: (view: GrantHistoryView) => ReactNode;
  // AB#ST-017, criteria 1-7 (FR-GDP-06): the Financial Summary of Grant Information.
  financialSummary?: (props: FinancialSummaryProps) => ReactNode;
  // AB#ST-009, criteria 1-4 (FR-GRT-02): the obligation period chart of the Grants page.
  obligationChart?: (props: ComponentProps<typeof ObligationPeriodChart>) => ReactNode;
}

// AB#ST-013, criterion 1 (FR-GDP-02): the Grant Detail tabs. Grant Information holds the grant's SF-425 reports (AB#ST-018).
// AB#ST-022, criterion 1 (FR-GDP-11): History is the event log of the grant.
// AB#FIX-05, criterion 1 (FR-GDP-02): Contacts lists the grant's grantor and recipient contacts, between the two tabs above.
export type GrantDetailTab = 'info' | 'contacts' | 'history';
export const GRANT_DETAIL_TABS: { key: GrantDetailTab; label: string }[] = [
  { key: 'info', label: 'Grant Information' },
  { key: 'contacts', label: 'Contacts' },
  { key: 'history', label: 'History' },
];

// AB#ST-013, criterion 1: the Grant Detail tab shown (Grant Information when none is given).
export function parseGrantDetailTab(value: string | null): GrantDetailTab {
  if (value === 'history') return 'history';
  // AB#FIX-05, criterion 1: ?tab=contacts opens the Contacts tab.
  if (value === 'contacts') return 'contacts';
  return 'info';
}

// AB#PAM-10, criterion 4 (FR-GDP-10): the data of the Contacts tab of Grant Detail: the primary assignment cards, the upcoming and
// expired assignments (Status and Source), and the grant associations (the other grants of the grant's recipient).
export interface GrantContactsView {
  primary: Assignment[];
  upcomingExpired: GrantContactRow[];
  // AB#PAM-10, round 2 (performance): the page of associations shown, with the total of all of them and the pager of the grid.
  associations: GrantRow[];
  associationsTotal: number;
  associationsPaging?: GridPaging;
}

export interface ContactsByGrantProps {
  grants?: GrantRow[];
  filters?: GrantFilters;
  selected?: GrantRow;
  assignments?: Assignment[];
  // AB#ST-007, criterion 2: the selected grant record's last change time (ISO); empty when not recorded.
  selectedUpdatedAt?: string;
  // AB#ST-011: the keyword the grants are searched by (already applied to `grants`).
  keyword?: string;
  // AB#ST-012, FR-GRID-02: the choices of each filter (by filter name), from all the grants.
  options?: Record<string, string[]>;
  // AB#ST-013, FR-GRID-03: the page of `grants` shown, with its paging controls. Without it every row is shown.
  paging?: GridPaging;
  // AB#ST-015, FR-GRID-05: the optional columns shown (keys of GRANT_GRID_OPTIONAL_COLUMNS); the default columns when not given.
  columns?: string[];
  // AB#ST-015, criterion 1: the Portfolio of each grant, by grant id.
  portfolios?: Record<number, string>;
  // AB#ST-015, FR-GRID-05: the open column checklist (its checked keys) and whether a refused save is shown.
  columnPicker?: { checked: string[]; error: boolean };
  // AB#ST-020, FR-FLT-02: the saved filters shown as the "Filters" row above the search box.
  savedFilters?: SavedFilter[];
  // AB#ST-030, criterion 1: the assignments of each grant (by grant id), so each staff name in a role cell shows its email and phone.
  assignmentsByGrant?: Map<number, Assignment[]>;
  // AB#ST-023, FR-FLT-05: true when the grid is Grant Detail (/grants/:id); its filters and chips then stay on that grant.
  detail?: boolean;
  // AB#ST-023, criterion 2: result of the last "Save filter" (saved, or refused for an invalid name).
  // AB#ST-019, AC4: 'duplicate' when the user already has a filter with that name on this grid.
  filterNotice?: 'saved' | 'saveError' | 'duplicate';
  // AB#ST-019, FR-FLT-01: the "Save Filters As…" dialog is open (?saveFilter=1).
  saveOpen?: boolean;
  // AB#ST-004, criterion 1 (BR-ALR-02): the active alerts of each grant, by grant id (grid badges).
  alertsByGrant?: Map<number, string[]>;
  // AB#ST-015, criterion 1 (FR-GDP-04): the payment request alert cards of the selected grant (Grant Detail only).
  paymentRequestAlerts?: PaymentRequestAlertCardItem[];
  // AB#ST-008, criteria 1-2 (FR-GRT-01): the metric tiles of the Grants page; not shown when not given.
  metricTiles?: GrantMetricTileData;
  // AB#ST-009, criteria 1-4 (FR-GRT-02): the active grants per obligation period bucket (the Grants page chart); not shown when not given.
  obligationCounts?: Record<ObligationKey, number>;
  // AB#ST-009, criterion 4: the bucket the grid is filtered to (?obligation=), if any.
  obligation?: ObligationKey;
  // AB#ST-013, criterion 1 (FR-GDP-02): the Grant Detail tab shown (Grant Information when not given).
  tab?: GrantDetailTab;
  // AB#ST-016, criteria 1-3 (FR-GDP-05): the Grant Detail right rail data; shown on Grant Detail only.
  rail?: GrantRailData;
  // AB#ST-018, criteria 1-2 (FR-GDP-07): the SF-425 reports of the selected grant (Grant Information), and whether the
  // "All" toggle shows the past reports too.
  ffrReports?: FfrReportView[];
  ffrShowAll?: boolean;
  // AB#ST-019, criteria 1-2 (FR-GDP-08): the Post-Award Amendments of the selected grant (Grant Information), already in
  // display order, and whether the toggle shows the completed ones too.
  paa?: PostAwardAmendmentRow[];
  paaShowAll?: boolean;
  // AB#ST-020, criteria 1-2 (FR-GDP-09): the Non-Competing Continuations of the selected grant (Grant Information), already in
  // display order, and whether the toggle shows the completed ones too.
  ncc?: NccRow[];
  nccShowAll?: boolean;
  // AB#ST-017, criteria 1-7 (FR-GDP-06): the PMS document number lines of the selected grant (Grant Information), the Active /
  // All toggle, and whether the toggle was just saved.
  financialLines?: PmsFinancialLine[];
  financialFilter?: FinancialFilter;
  financialSaved?: boolean;
  // AB#ST-022, criteria 1-3 (FR-GDP-11): the History tab's event log, filters and field error (History tab only).
  history?: GrantHistoryView;
  // AB#PAM-10, criterion 4 (FR-GDP-10): the Contacts tab data (Contacts tab only).
  grantContacts?: GrantContactsView;
  // AB#PAM-10, criterion 1 (FR-GDP-02): the PAM notes of the selected grant (Grant Information tab only), newest first: the page shown.
  notes?: GrantNoteRecord[];
  // AB#PAM-10, round 3 (correctness): the total of the grant's notes and the pager of the notes (Grant Information tab only).
  notesTotal?: number;
  notesPaging?: GridPaging;
  // The render functions of the parts drawn by other modules.
  renderers?: GrantViewRenderers;
  // AB#PAM-10, criterion 2 (FR-CON-01): the page the grid's links go to: '/grants' (Grants) or '/contacts-by-grant' (Contacts).
  path?: string;
  // AB#PAM-10, criteria 1-2 and 10: the Contacts By Grant page (its title, its view tabs, and no metric tiles or chart).
  contactsView?: boolean;
  // AB#PAM-10, criterion 7 (FR-GRID-01): the keyword the Assignments panel is searched by (pq).
  panelKeyword?: string;
}

// AB#ST-016: the Grant Detail page is two columns (the content, then the right rail); the rail wraps below on narrow screens.
const RAIL_LAYOUT_STYLE = { display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-start' } as const;
const RAIL_MAIN_STYLE = { flex: '1 1 0', minWidth: 0 } as const;
// AB#ST-022, AC1 (10-13 spec): the item count of a side panel sits at the bottom right.
export const ITEM_COUNT_STYLE = { textAlign: 'right' } as const;

// AB#ST-012, FR-GRID-02: each Grants filter is a multi-select (Status is the grant's status field).
// AB#ST-018, AC2 (FR-UI-06, 07-grants.md): the Filters in the spec's order. Row 1: PORTFOLIO, REGION, GRANT PROGRAM,
// PROGRAM OFFICE, RECIPIENT, GMM/MGM, STATUS. Row 2: PROJECT END DATE, GMS, GMO, PO, PAO, NOTE TAG, TASK STATUS, ALERT.
const FILTER_FIELDS: { name: keyof GrantFilters; label: string }[] = [
  { name: 'portfolio', label: 'Portfolio' },
  { name: 'region', label: 'Region' },
  { name: 'grantProgram', label: 'Grant Program' },
  { name: 'programOffice', label: 'Program Office' },
  // AB#ST-010, AC5 (FR-GRT-03): Recipient and GMM/MGM filters.
  { name: 'recipient', label: 'Recipient' },
  { name: 'gsModule', label: 'GMM/MGM' },
  { name: 'status', label: 'Status' },
  // AB#ST-010, AC5 (FR-GRT-03): Project End Date and Alert filters.
  { name: 'projectEnd', label: 'Project End Date' },
  { name: 'gms', label: 'GMS' },
  { name: 'gmo', label: 'GMO' },
  { name: 'po', label: 'PO' },
  { name: 'pao', label: 'PAO' },
  // AB#PAM-10, criterion 2 (FR-CON-01): the AO and PI/PD filters of the By Grant grid (their role columns).
  { name: 'ao', label: 'AO' },
  { name: 'pipd', label: 'PI/PD' },
  { name: 'noteTag', label: 'Note Tag' },
  { name: 'taskStatus', label: 'Task Status' },
  { name: 'alert', label: 'Alert' },
];

// AB#ST-011, FR-GRID-01: placeholder of the keyword search box on the grids.
export const KEYWORD_PLACEHOLDER = 'Search using keywords...';

// AB#ST-011, criterion 2 / AB#ST-010, AC5 (FR-GRID-01, FR-GRT-03): keyword search over the Grants grid's searchable columns:
// FAIN, Recipient, Grant Program, and the GMS and GMO names. Case-insensitive, matches part of a value; an empty keyword
// matches every grant.
export function matchesGrantKeyword(g: GrantRow, keyword: string): boolean {
  const needle = keyword.trim().toLowerCase();
  if (needle === '') return true;
  return [g.fain, g.recipient, g.grantProgram, ...g.people.GMS, ...g.people.GMO].some((v) => (v ?? '').toLowerCase().includes(needle));
}

// Query string of a grants page: the filter values, the keyword, the grant selected (when given) and any base parameters first.
export function queryFor(filters: GrantFilters, id?: number, base: Record<string, string> = {}, keyword = ''): string {
  const p = new URLSearchParams(base);
  for (const f of FILTER_FIELDS) {
    const v = filters[f.name];
    // AB#ST-012, criterion 1: an explicitly empty Grants Status is kept empty (a missing status brings the defaults back).
    if (f.name === 'status' && v !== undefined && filterValues(v).length === 0) p.set('status', '');
    // AB#ST-012, FR-GRID-02: one parameter per selected value.
    for (const x of filterValues(v)) p.append(f.name, x);
  }
  if (keyword) p.set('q', keyword);
  if (id !== undefined) p.set('grant', String(id));
  const s = p.toString();
  return s ? `?${s}` : '';
}

// AB#ST-020, FR-FLT-02: a saved filter, shown as a chip in the "Filters" row above the search box. `filters` holds the
// filter values the saved filter sets (fields without values are not part of it).
export interface SavedFilter {
  id: number;
  name: string;
  filters: GrantFilters;
}

// AB#ST-021, criterion 1 (FR-FLT-03): the query of a Grants page with the given filters (a saved filter's query). The status
// parameter is always sent, so such a query is never empty: an empty query is a fresh open, which applies the default saved filter.
export function savedFilterQuery(filters: GrantFilters, keyword = ''): string {
  const p = new URLSearchParams(queryFor(filters, undefined, {}, keyword).replace(/^\?/, ''));
  if (!p.has('status')) for (const s of GRANT_STATUS_DEFAULTS) p.append('status', s);
  const s = p.toString();
  return s ? `?${s}` : '';
}

// AB#ST-020, criterion 3: a saved filter is applied when the grid has the values of every filter it sets (in any order).
// The comparison is inline so the function stays self-contained.
export function savedFilterApplied(current: GrantFilters, saved: GrantFilters): boolean {
  const set = FILTER_FIELDS.filter((f) => filterValues(saved[f.name]).length > 0);
  return set.length > 0 && set.every((f) => {
    const x = [...filterValues(current[f.name])].sort();
    const y = [...filterValues(saved[f.name])].sort();
    return x.length === y.length && x.every((v, i) => v === y[i]);
  });
}

// AB#ST-020, criteria 2-3: clicking a saved filter that is not applied sets its filters; clicking an applied one removes them.
// Filters the saved filter does not set are kept.
export function savedFilterToggled(current: GrantFilters, saved: GrantFilters): GrantFilters {
  const applied = savedFilterApplied(current, saved);
  const next: GrantFilters = { ...current };
  for (const f of FILTER_FIELDS) {
    if (filterValues(saved[f.name]).length === 0) continue;
    // AB#ST-020, criterion 3: removing an applied Grants Status keeps the explicit "no status restriction" state (an empty list).
    const removed = f.name === 'status' ? [] : undefined;
    Object.assign(next, { [f.name]: applied ? removed : saved[f.name] });
  }
  return next;
}

export interface GrantsGridProps {
  caption: string;
  grants: GrantRow[];
  // AB#ST-030, criterion 1: the assignments of each grant (by grant id) for the email and phone of each role cell's names.
  assignmentsByGrant?: Map<number, Assignment[]>;
  // The grant currently selected in the grid (its row is marked aria-selected).
  selectedId?: number;
  // Where the cells of a row link (the whole row is clickable; only the FAIN link is a tab stop).
  rowHref: (id: number) => string;
  // AB#ST-015, FR-GRID-05: the optional columns shown (keys of GRANT_GRID_OPTIONAL_COLUMNS); the default columns when not given.
  columns?: string[];
  // AB#ST-015, criterion 1: the Portfolio of each grant, by grant id.
  portfolios?: Record<number, string>;
  // AB#ST-004, criterion 1 (BR-ALR-02): the active alerts of each grant, by grant id.
  alertsByGrant?: Map<number, string[]>;
  // AB#ST-004, criterion 1 (BR-ALR-02): draws the Alerts cell (alert badges); the alert names as text when not given.
  renderAlerts?: (alerts: string[]) => ReactNode;
  // AB#PAM-10, criterion 6 (FR-CON-01): the Contacts By Grant grid. Only the FAIN is a link, so the other cells are plain text
  // (no row-cell links and no "show more" links); the row click still opens the Assignments panel.
  plainCells?: boolean;
}

// AB#ST-017, FR-GRID-07 criterion 3: a role cell lists this many names; a longer list shows "show more".
const ROLE_CELL_NAME_LIMIT = 3;

// AB#ST-017, FR-GRID-07 criterion 2: the names of a role column, alphabetical.
function roleNames(g: GrantRow, key: string): string[] {
  return [...g.people[key as GrantRole]].sort((a, b) => a.localeCompare(b));
}

// AB#ST-015, FR-GRID-05: the text of one optional column of a grant row. Columns without a stored value show an en dash.
// AB#ST-025, criterion 1: exported by the Excel export (same values as the screen).
export function gridCellText(g: GrantRow, key: string, portfolios: Record<number, string>, alerts: string[] = []): string {
  if ((GRANT_ROLES as readonly string[]).includes(key)) {
    // AB#ST-008, criterion 1: no contact in this role shows an en dash.
    // AB#ST-017, criteria 2-3: names are comma-separated and alphabetical; the first names only (see "show more").
    const names = roleNames(g, key).slice(0, ROLE_CELL_NAME_LIMIT);
    return names.length === 0 ? EMPTY_VALUE : names.join(', ');
  }
  // AB#ST-010, AC1 / FR-GRT-03: the other columns; an empty value shows an en dash.
  const value = (() => {
    switch (key) {
      case 'alerts': return alerts.join(', ');
      case 'portfolio': return portfolios[g.id] ?? '';
      case 'recipient': return g.recipient;
      case 'grantProgram': return g.grantProgram;
      case 'programOffice': return g.programOffice;
      case 'projectPeriod': return g.projectPeriodEnd ?? '';
      // AB#ST-010, AC4 (BR-GEN-01): the readable status.
      case 'status': return g.status ?? '';
      case 'region': return g.region;
      case 'gmmMgm': return g.gsModule;
      case 'budgetPeriod': return g.budgetPeriodEnd ?? '';
      default: return '';
    }
  })();
  return value.trim() === '' ? EMPTY_VALUE : value.trim();
}

// AB#ST-030, criterion 1: the text of a role cell of the Grants grid: each contact name (the first names, as gridCellText)
// with its email and phone; an en dash for a value not recorded. The details come from the grant's assignments, matched by
// name and role (a name with no assignment shows en dashes).
function roleContactCellText(g: GrantRow, key: string, assignments: Assignment[]): string {
  const names = roleNames(g, key).slice(0, ROLE_CELL_NAME_LIMIT);
  if (names.length === 0) return EMPTY_VALUE;
  return names
    .map((name) => {
      const a = assignments.find((x) => x.name === name && parseRoles(x.role).includes(key)) ?? assignments.find((x) => x.name === name);
      return `${name} (${orEmptyDash(a?.email)}, ${orEmptyDash(a?.phone)})`;
    })
    .join(', ');
}

// The Grants grid: FAIN (opens Grant Detail) and the chosen columns (by default one column per GRANT_ROLES role).
// Shared by By Grant and the Grant Program / Program Office / Portfolio record pages (AB#ST-010, criterion 2), so both
// show the same columns.
export function GrantsGrid({
  caption, grants, selectedId, rowHref, columns = defaultGridColumnKeys(), portfolios = {}, assignmentsByGrant = new Map<number, Assignment[]>(),
  alertsByGrant = new Map<number, string[]>(), renderAlerts, plainCells = false,
}: GrantsGridProps) {
  // AB#ST-015, FR-GRID-05: the chosen columns, in grid order.
  const shown = GRANT_GRID_OPTIONAL_COLUMNS.filter((c) => columns.includes(c.key));
  return (
    <>
    <table>
      <caption>{caption}</caption>
      <thead>
        <tr>
          {/* AB#ST-018, AC1-AC2 (07-grants.md): the grid starts with a selection checkbox column, then FAIN. */}
          <th scope="col"><input type="checkbox" aria-label="Select all grants" /></th>
          <th scope="col">FAIN</th>
          {shown.map((c) => (
            <th scope="col" key={c.key}>{c.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {grants.map((g) => (
          // AB#ST-022, criterion 1 (FR-UI-08): a click on the row (outside its own links) opens the Assignments panel of the grant.
          <tr key={g.id} aria-selected={selectedId === g.id} data-open-panel="true" data-open-href={rowHref(g.id)}>
            <td><input type="checkbox" aria-label={`Select grant ${g.fain}`} /></td>
            {/* AB#ST-003, criterion 1: the FAIN opens Grant Detail. */}
            <th scope="row">
              <a href={grantDetailHref(g.id)}>{g.fain}</a>
            </th>
            {/* Every cell links to the panel so the whole row is clickable; only the FAIN link is a tab stop,
                keeping keyboard navigation simple. */}
            {shown.map((c) => {
              // AB#ST-004, criterion 1 (BR-ALR-02) / AB#ST-010, AC1: the Alerts column has one colored badge per active alert, in display order.
              if (c.key === 'alerts') {
                const alerts = alertsByGrant.get(g.id) ?? [];
                return (
                  <td key={c.key}>
                    {renderAlerts ? renderAlerts(alerts) : (alerts.join(', ') || EMPTY_VALUE)}
                  </td>
                );
              }
              // AB#ST-017, criterion 3: a long list of names gets a "show more" link (the row's panel lists every name).
              const hasMore = !plainCells && (GRANT_ROLES as readonly string[]).includes(c.key) && roleNames(g, c.key).length > ROLE_CELL_NAME_LIMIT;
              const cellText = (GRANT_ROLES as readonly string[]).includes(c.key)
                ? roleContactCellText(g, c.key, assignmentsByGrant.get(g.id) ?? [])
                : gridCellText(g, c.key, portfolios, alertsByGrant.get(g.id) ?? []);
              // AB#PAM-10, criterion 6 (FR-CON-01): on Contacts By Grant the cell is plain text, not a link.
              if (plainCells) return <td key={c.key}>{cellText}</td>;
              return (
                <td key={c.key}>
                  <a
                    href={rowHref(g.id)}
                    tabIndex={-1}
                    style={{ display: 'block', color: 'inherit', textDecoration: 'none' }}
                  >
                    {cellText}
                  </a>
                  {hasMore && (
                    <>
                      {' '}
                      <a href={rowHref(g.id)}>show more</a>
                    </>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
    {/* MSG-07 / ST-009, criterion 1: a grid with no rows shows "No items available". */}
    {grants.length === 0 && <NoItemsMessage />}
    </>
  );
}

// AB#ST-015, FR-GRID-05: the Show/Select Grid Columns control. Closed, it is a link that opens the checklist (?columns=edit);
// open, it is a form that saves the checked columns (POST /grants/columns) for this user and grid.
export function GridColumnsPicker({
  path,
  query,
  checked,
  error = false,
}: {
  path: string;
  query: string;
  checked?: string[];
  error?: boolean;
}) {
  const params = new URLSearchParams(query.replace(/^\?/, ''));
  params.delete('columns');
  params.delete('pick');
  params.delete('colsError');
  const hrefWith = (extra: Record<string, string>): string => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(extra)) p.set(k, v);
    const s = p.toString();
    return `${path}${s ? `?${s}` : ''}`;
  };
  if (checked === undefined) {
    return (
      <p>
        <a id="grid-columns-link" href={hrefWith({ columns: 'edit' })}>Show/Select Grid Columns</a>
      </p>
    );
  }
  const returnTo = hrefWith({});
  return (
    <section aria-labelledby="grid-columns-title" id="grid-columns">
      <h2 id="grid-columns-title">Show/Select Grid Columns</h2>
      {error && <p role="alert">The column choice could not be saved. Choose the columns again.</p>}
      <p>
        <a href={hrefWith({ columns: 'edit', pick: 'all' })}>Select All</a>{' '}
        <a href={hrefWith({ columns: 'edit', pick: 'default' })}>Select Default</a>{' '}
        <a href={hrefWith({ columns: 'edit', pick: 'none' })}>Select None</a>
      </p>
      <form method="post" action="/grants/columns">
        <input type="hidden" name="returnTo" value={returnTo} />
        <fieldset>
          <legend>Columns</legend>
          {GRANT_GRID_OPTIONAL_COLUMNS.map((c) => (
            <p key={c.key}>
              <label>
                <input type="checkbox" name="col" value={c.key} defaultChecked={(checked ?? []).includes(c.key)} /> {c.label}
              </label>
            </p>
          ))}
        </fieldset>
        <button type="submit">Save columns</button>
      </form>
    </section>
  );
}

// AB#ST-012, FR-GRID-02: a multi-select filter with a visible label. Selected values stay in the list even when the
// data no longer offers them, so the user can see and clear them.
export function MultiFilterSelect({
  name,
  label,
  selected,
  options,
}: {
  name: string;
  label: string;
  selected: string[];
  options: string[];
}) {
  // AB#ST-006, criterion 1 (00-shared.md, Filter bar): drawn as the shared bordered filter box ("Any" when nothing is selected).
  const items = [...new Set([...options, ...selected])];
  return (
    <GridFilterSelect
      multiple
      id={`filter-${name}`}
      name={name}
      label={label}
      selected={selected}
      options={items.map((v) => ({ value: v, label: v }))}
    />
  );
}

// AB#ST-006, criteria 1-3 (00-shared.md, Filter bar): the filter rows wrap; the icon buttons sit at the end of the first row.
const FILTER_ROW_STYLE = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 6 } as const;

// The Filters form of the Grants view. Shared with the record pages (AB#ST-010, criterion 2, FR-GRID), so the same
// filters apply there. hiddenFields keep the page's own context (e.g. the record's value) when the form is submitted.
// AB#ST-012, criteria 2-4: Clear Filters links to clearHref, the page without filters (its defaults).
// AB#ST-016, criterion 1: Refresh links to refreshHref, the grid's current URL with its applied filters, so the grid reloads
// and the filters stay applied.
export function GrantFilterForm({
  filters,
  action,
  hiddenFields = {},
  keyword = '',
  options = {},
  clearHref,
  refreshHref,
  savedFilters = [],
  savedFilterHref,
  manageHref,
  saveAsHref,
  exportHref,
}: {
  filters: GrantFilters;
  action: string;
  hiddenFields?: Record<string, string>;
  keyword?: string;
  options?: Record<string, string[]>;
  clearHref: string;
  refreshHref?: string;
  // AB#ST-025, criteria 1-4 (FR-EXP-01): the Export icon's link (the grants that match the filters); omitted when not given.
  exportHref?: string;
  savedFilters?: SavedFilter[];
  // AB#ST-020: the link of the grid with the given filters (a saved filter's chip applies or removes it).
  savedFilterHref?: (next: GrantFilters) => string;
  // AB#ST-022, FR-FLT-04: the "Manage My Filters" page (the link is shown when given).
  manageHref?: string;
  // AB#ST-019, FR-FLT-01: the link that opens the "Save Filters As…" dialog (the item is shown when given).
  saveAsHref?: string;
}) {
  return (
    <form method="get" action={action} aria-label="Filters">
      {Object.entries(hiddenFields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {/* AB#ST-012, criterion 1: the form always sends status, so a status cleared by the user is not replaced by the defaults. */}
      <input type="hidden" name="status" value="" />
      {/* AB#ST-020, criteria 1-3 (FR-FLT-02): the "Filters" row of saved filters above the search box. */}
      {savedFilters.length > 0 && savedFilterHref !== undefined && (
        <p id="saved-filters" role="group" aria-labelledby="saved-filters-title">
          <span id="saved-filters-title">Filters</span>{' '}
          {savedFilters.map((s) => {
            const applied = savedFilterApplied(filters, s.filters);
            return (
              <a
                key={s.id}
                href={savedFilterHref(savedFilterToggled(filters, s.filters))}
                aria-current={applied ? 'true' : undefined}
                className={applied ? 'saved-filter saved-filter-applied' : 'saved-filter'}
              >
                {s.name}
                {applied ? ' (applied)' : ''}
              </a>
            );
          })}
        </p>
      )}
      {/* AB#ST-019, FR-FLT-01: the funnel icon opens the menu: Clear Filters, Save Filters As…, Manage My Filters.
          A native details/summary, so it works with the keyboard. */}
      <details id="filter-menu">
        <summary aria-label="Filter menu" title="Filter menu">
          {/* AB#ST-019, FR-FLT-01: funnel icon (SVG, decorative; the summary's aria-label names the control). */}
          <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 24 24" style={{ verticalAlign: 'middle' }}>
            <path d="M3 4h18l-7 8.5V19l-4 2v-8.5z" fill="currentColor" />
          </svg>{' '}Filter menu
        </summary>
        <ul>
          {saveAsHref !== undefined && (
            <li>
              <a id="grid-save-as" href={saveAsHref}>Save Filters As…</a>
            </li>
          )}
          {manageHref !== undefined && (
            <li>
              <a id="saved-filters-manage" href={manageHref}>Manage My Filters</a>
            </li>
          )}
        </ul>
      </details>
      {/* AB#ST-006, criteria 1-3 (FR-UI-02, 00-shared.md Filter bar): row one holds the keyword search (SEARCH button), the
          filter boxes and, at its end, the Export, Saved filters and Refresh icon buttons. AB#ST-011, criterion 1 (FR-GRID-01):
          the keyword travels as "q". */}
      <div className="pam-filter-row" style={FILTER_ROW_STYLE}>
        <FilterSearchBox id="filter-q" name="q" value={keyword} />
        {FILTER_FIELDS.map((f) => (
          <MultiFilterSelect
            key={f.name}
            name={f.name}
            label={f.label}
            // AB#ST-018, AC1 (07-grants.md): with no Status chosen (status not in the query) the grid applies the default
            // statuses, so the STATUS control shows them too. An explicitly empty Status (an empty list) shows nothing.
            selected={f.name === 'status' && filters.status === undefined ? [...GRANT_STATUS_DEFAULTS] : filterValues(filters[f.name])}
            options={options[f.name] ?? []}
          />
        ))}
        <FilterIconButtons
          idPrefix="grid"
          exportHref={exportHref}
          exportLabel="Export grants to Excel"
          savedFiltersHref={manageHref}
          refreshHref={refreshHref}
        />
      </div>
      {/* AB#FIX-10, criterion 3: the button label is "Apply Filters" (00-shared.md Filter bar). Clear Filters sits beside it,
          outside the collapsed filter menu, so both buttons are always visible. */}
      <button type="submit">Apply Filters</button>{' '}
      <a id="grant-clear" href={clearHref}>Clear Filters</a>
    </form>
  );
}

// AB#ST-019, FR-FLT-01 / AB#ST-023, criteria 1-2: the "Save Filters As…" dialog. It posts the grid's filters under a name
// (POST /saved-filters/save); returnTo is the page the dialog was opened on, which the server checks.
function SaveFilterDialog({ returnTo, notice }: { returnTo: string; notice?: 'saved' | 'saveError' | 'duplicate' }) {
  const error = notice === 'saveError'
    ? 'Enter a filter name of up to 100 characters.'
    : notice === 'duplicate'
      ? 'A saved filter with this name already exists. Enter another name.'
      : undefined;
  return (
    <section aria-labelledby="save-filter-title" id="save-filter">
      <h2 id="save-filter-title">Save Filters As…</h2>
      <form method="post" action="/saved-filters/save">
        <input type="hidden" name="returnTo" value={returnTo} />
        <p>
          <label htmlFor="save-filter-name">Filter name</label>{' '}
          <input
            id="save-filter-name"
            name="name"
            type="text"
            maxLength={100}
            required
            aria-invalid={error === undefined ? undefined : 'true'}
            aria-describedby={error === undefined ? undefined : 'save-filter-error'}
          />
        </p>
        {error !== undefined && <p id="save-filter-error" role="alert">{error}</p>}
        <p>
          <label>
            <input type="checkbox" name="makeDefault" value="1" /> Make this my default filter
          </label>
        </p>
        <p>
          <button type="submit">Save filter</button>{' '}
          <a href={returnTo}>Cancel</a>
        </p>
      </form>
    </section>
  );
}

// AB#ST-019, FR-FLT-01 / AB#ST-023, criterion 2: the "Save Filters As…" form, exported under its form name.
export { SaveFilterDialog as SaveFilterForm };

// The Assignments pop-out panel of the selected grant. Shared by By Grant and the record pages (AB#ST-010, criterion 2).
// closeHref is the page the Close link returns to (the same filters, without the selected grant).
export function AssignmentsPanel({
  selected,
  assignments,
  selectedUpdatedAt,
  closeHref,
  showActions = true,
  searchAction,
  listQuery = '',
  panelKeyword = '',
  plainCells = false,
}: {
  selected: GrantRow;
  assignments: Assignment[];
  selectedUpdatedAt: string;
  closeHref: string;
  // AB#PAM-10, criterion 6 (FR-CON-02): on the Contacts By Grant page the panel's names and emails are plain text (no links).
  plainCells?: boolean;
  // AB#ST-012: Grant Detail shows these actions in its header instead, so the panel leaves them out there.
  showActions?: boolean;
  // AB#PAM-10, criterion 7 (FR-GRID-01): the page the panel's keyword search goes to, the list's own query (kept by the search and
  // the refresh), and the keyword applied. The panel has no search, refresh when searchAction is not given.
  searchAction?: string;
  listQuery?: string;
  panelKeyword?: string;
}) {
  // AB#PAM-10, criterion 7: the panel keyword filters the panel's own rows (the grant's assignments).
  const needle = panelKeyword.trim().toLowerCase();
  const rows = needle === ''
    ? assignments
    : assignments.filter((a) => [a.name, a.phone, a.email, grantRoleLabel(a.role)].some((v) => (v ?? '').toLowerCase().includes(needle)));
  // The panel's hidden fields: the list's query without the panel keyword.
  const listParams = new URLSearchParams(listQuery.replace(/^\?/, ''));
  listParams.delete('pq');
  const hiddenFields = [...listParams.entries()];
  const refreshParams = new URLSearchParams(listParams);
  if (panelKeyword !== '') refreshParams.set('pq', panelKeyword);
  const refreshQuery = refreshParams.toString();
  return (
    <aside role="dialog" aria-labelledby="assignments-title" id="assignments-panel">
      <CloseIconLink href={closeHref} />
      {/* AB#ST-022, AC1 (FR-UI-08, 10-13 spec): the panel is titled "Assignments". */}
      <h2 id="assignments-title">Assignments</h2>
      {/* AB#ST-007, criterion 2: the Last Updated date of the grant record (yyyy-mm-dd). */}
      <p>Last Updated: {formatStoredDate(selectedUpdatedAt) || 'Not available'}</p>
      {showActions && <GrantActionLinks grant={selected} />}
      {/* AB#PAM-10, criterion 7 (FR-GRID-01): the panel's own keyword search. */}
      {searchAction !== undefined && (
        <form method="get" action={searchAction} aria-label="Assignments search">
          {hiddenFields.map(([k, v], i) => (
            <input key={`${k}-${i}`} type="hidden" name={k} value={v} />
          ))}
          <FilterSearchBox id="assignments-pq" name="pq" value={panelKeyword} />
        </form>
      )}
      <p>
        <a
          href={`/grants/${selected.id}/export`}
          aria-label="Export assignments"
          title="Export"
        >
          <span aria-hidden="true">&#x2B07;</span> Export
        </a>
        {searchAction !== undefined && (
          <>
            {' '}
            <a href={`${searchAction}${refreshQuery === '' ? '' : `?${refreshQuery}`}`} aria-label="Refresh assignments" title="Refresh">Refresh</a>
          </>
        )}
      </p>
      {/* AB#ST-022, AC1 (10-13 spec, From BY GRANT): the columns are Name, Phone, Email, Role, Start Date and End Date. */}
      <table>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Phone</th>
            <th scope="col">Email</th>
            <th scope="col">Role</th>
            <th scope="col">Start Date</th>
            <th scope="col">End Date</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((a, i) => (
            <tr key={i}>
              <td>{a.name.trim() === '' ? EMPTY_VALUE : plainCells ? a.name : <ContactLink name={a.name} email={a.email} role={a.role} />}</td>
              <td>{orEmptyDash(a.phone)}</td>
              <td>{a.email.trim() === '' ? EMPTY_VALUE : plainCells ? a.email : <EmailLink address={a.email} />}</td>
              {/* AB#PAM-10, criterion 7 (FR-CON-02): role names as the panel labels them ("GMS Assignment", "Grant PI/PD"). */}
              <td>{orEmptyDash(grantRoleLabel(a.role))}</td>
              <td>{formatStoredDate(a.startDate) || EMPTY_VALUE}</td>
              <td>{formatStoredDate(a.endDate) || EMPTY_VALUE}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* MSG-07 / ST-009, criterion 1: an assignments grid with no rows shows "No items available". */}
      {rows.length === 0 && <NoItemsMessage />}
      {/* 10-13 spec: the item count sits bottom right. */}
      {rows.length > 0 && <p style={ITEM_COUNT_STYLE}><strong>{rows.length}</strong> items</p>}
    </aside>
  );
}

// AB#PAM-10, criterion 1-2 (FR-CON-01): the Contacts By Grant page. Its own route, separate from the Grants page (/grants).
export const CONTACTS_BY_GRANT_PATH = '/contacts-by-grant';

// AB#ST-021, criteria 1-2 (FR-UI-08): the Contacts views tabs, BY GRANT, BY RECIPIENT and BY CONTACT, drawn in place of the sidebar
// links on every Contacts page. The tab of the current page is marked with aria-current.
export function ContactsViewTabs({ current }: { current: 'grant' | 'recipient' | 'contact' }) {
  const tabs: { key: 'grant' | 'recipient' | 'contact'; label: string; href: string }[] = [
    { key: 'grant', label: 'By Grant', href: CONTACTS_BY_GRANT_PATH },
    { key: 'recipient', label: 'By Recipient', href: '/contacts-by-recipient' },
    { key: 'contact', label: 'By Contact', href: '/contacts-by-contact' },
  ];
  return (
    <nav className="view-tabs" aria-label="Contacts views">
      {tabs.map((t) => (
        <a
          key={t.key}
          href={t.href}
          className={current === t.key ? 'active' : undefined}
          aria-current={current === t.key ? 'page' : undefined}
        >
          {t.label}
        </a>
      ))}
    </nav>
  );
}

// AB#ST-012, criteria 1-2 (00-shared.md Side panel): the close icon (square with x) above the panel's top-right corner. A link to
// closeHref, so it closes the panel with the keyboard too; it is named "Close".
export function CloseIconLink({ href }: { href: string }) {
  return (
    <a href={href} className="panel-close" aria-label="Close" title="Close">
      <svg aria-hidden="true" focusable="false" width="10" height="10" viewBox="0 0 10 10">
        <path d="M1 1L9 9M9 1L1 9" stroke="currentColor" strokeWidth="1.5" fill="none" />
      </svg>
    </a>
  );
}

// AB#PAM-10, round 2: the Grant Detail page header (title left, action links top right).
const DETAIL_HEADER_STYLE = { display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem' } as const;
const DETAIL_ACTIONS_STYLE = { marginLeft: 'auto', textAlign: 'right' } as const;
// AB#PAM-10, criterion 8: the Contacts page header (title left, action buttons top right).
const TOP_ACTIONS_STYLE = { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' } as const;

// The action links of the selected grant (Add Recipient Contact, Edit Grantor Assignment, Send Email), each only when its
// feature is on or it applies to the grant.
function GrantActionLinks({ grant }: { grant: GrantRow }) {
  return (
    <>
      {isContactEditEnabled() && (
        <>
          <a href={`/recipient-contacts/new?grant=${grant.id}`}>Add Recipient Contact</a>{' '}
        </>
      )}
      {isAssignmentEditEnabled() && grant.gsModule === 'MGM' && (
        <>
          <a href={`/grants/${grant.id}/edit-assignment`}>Edit Grantor Assignment</a>{' '}
        </>
      )}
      <a href={`/send-email?grant=${grant.id}`}>Send Email</a>{' '}
    </>
  );
}

// AB#ST-018, criteria 1-2 (FR-GDP-07): the column headers of the SF-425 reports grid, in the specified order.
const FFR_HEADERS = [
  'Document Number',
  'Alerts',
  'Report Type (SF-425)',
  'Reporting Period',
  'Frequency',
  'Due Date',
  'Submit Date',
  'Agency Review Date',
  'Status',
];

// AB#ST-018, criteria 1-2 (FR-GDP-07): the SF-425 reports of the grant (Grant Information). The grid shows the open reports
// (not yet submitted). The "All" toggle (?ffr=all) adds the past (submitted) reports. Dates show as yyyy-mm-dd text; an
// empty value shows an en dash.
export function FfrReportsSection({
  grantId,
  reports,
  showAll,
  renderAlerts,
}: {
  grantId: number;
  reports: FfrReportView[];
  showAll: boolean;
  renderAlerts?: (alerts: string[]) => ReactNode;
}) {
  const openHref = `/grants/${grantId}?tab=info`;
  const allHref = `${openHref}&ffr=all`;
  const dateCell = (value: string): string => formatStoredDate(value) || EMPTY_VALUE;
  return (
    <section aria-labelledby="ffr-title" id="ffr-reports">
      <h2 id="ffr-title">SF-425 Financial Reports</h2>
      <nav aria-label="Which SF-425 reports to show">
        <a href={openHref} aria-current={showAll ? undefined : 'true'}>Open</a>{' '}
        <a href={allHref} aria-current={showAll ? 'true' : undefined}>All</a>
      </nav>
      {reports.length === 0 ? (
        <NoItemsMessage />
      ) : (
        <table>
          <caption>{showAll ? 'All SF-425 reports' : 'Open SF-425 reports'}</caption>
          <thead>
            <tr>
              {FFR_HEADERS.map((h) => (
                <th scope="col" key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {reports.map((r, i) => (
              <tr key={`${r.documentNumber}-${i}`}>
                <td>{orEmptyDash(r.documentNumber)}</td>
                <td>{renderAlerts ? renderAlerts(r.alerts) : (r.alerts.join(', ') || EMPTY_VALUE)}</td>
                <td>SF-425</td>
                <td>{orEmptyDash(r.reportingPeriod)}</td>
                <td>{orEmptyDash(r.frequency)}</td>
                <td>{dateCell(r.dueDate)}</td>
                <td>{dateCell(r.submitDate)}</td>
                <td>{dateCell(r.agencyReviewDate)}</td>
                <td>{orEmptyDash(r.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

// AB#PAM-10, criterion 1 (FR-GDP-02): the PAM Notes of the grant, a collapsible card (open by default) with a table of the
// notes, newest first. Dates show as yyyy-mm-dd text; an empty value shows an en dash.
// AB#PAM-10, round 3 (correctness): `notes` is the page shown; the pager (with the total of all notes) reaches the others.
export function PamNotesSection({ notes, total, paging }: { notes: GrantNoteRecord[]; total?: number; paging?: GridPaging }) {
  return (
    <details id="pam-notes" open style={{ marginBottom: '1rem' }}>
      <summary><strong>PAM Notes</strong></summary>
      {notes.length === 0 ? (
        <NoItemsMessage />
      ) : (
        <table>
          <caption>PAM notes of the grant</caption>
          <thead>
            <tr>
              <th scope="col">Tag</th>
              <th scope="col">Note</th>
              <th scope="col">Created By</th>
              <th scope="col">Created On</th>
            </tr>
          </thead>
          <tbody>
            {notes.map((n) => (
              <tr key={n.id}>
                <td>{orEmptyDash(n.tag)}</td>
                <td>{orEmptyDash(n.text)}</td>
                <td>{orEmptyDash(n.createdBy)}</td>
                <td>{formatStoredDate(n.createdAt) || EMPTY_VALUE}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {paging !== undefined && total !== undefined && total > 0 && (
        <Pager idPrefix="pam-notes" label="PAM notes pages" total={total} {...paging} />
      )}
    </details>
  );
}

// AB#ST-019, criteria 1-2 (FR-GDP-08): the column headers of the Post-Award Amendments grid, in the specified order.
const PAA_HEADERS = ['Application Number', 'Alerts', 'PAA Type', 'Date Received', 'Days Since Received', 'Status', 'Substatus'];

// AB#ST-019, criteria 1-2 (FR-GDP-08): the Post-Award Amendments of the grant (Grant Information). Open items come first (rows
// are already ordered). The toggle (?paa=all) adds the completed items. Dates show as yyyy-mm-dd text; an empty value shows an
// en dash.
export function PostAwardAmendmentsSection({
  grantId,
  rows,
  showAll,
  renderAlerts,
}: {
  grantId: number;
  rows: PostAwardAmendmentRow[];
  showAll: boolean;
  renderAlerts?: (alerts: string[]) => ReactNode;
}) {
  const openHref = `/grants/${grantId}?tab=info`;
  const allHref = `${openHref}&paa=all`;
  return (
    <section aria-labelledby="paa-title" id="paa">
      <h2 id="paa-title">Post-Award Amendments</h2>
      {/* AB#ST-019, criterion 2: the toggle shows the completed items or hides them again. */}
      <p>
        <a id="paa-toggle" href={showAll ? openHref : allHref}>{showAll ? 'Hide completed' : 'Show completed'}</a>
      </p>
      {rows.length === 0 ? (
        <NoItemsMessage />
      ) : (
        <table>
          <caption>{showAll ? 'All Post-Award Amendments' : 'Open Post-Award Amendments'}</caption>
          <thead>
            <tr>
              {PAA_HEADERS.map((h) => (
                <th scope="col" key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{orEmptyDash(r.applicationNumber)}</td>
                <td>{renderAlerts ? renderAlerts(r.alerts) : (r.alerts.join(', ') || EMPTY_VALUE)}</td>
                <td>{orEmptyDash(r.paaType)}</td>
                <td>{formatStoredDate(r.dateReceived) || EMPTY_VALUE}</td>
                <td>{r.daysSinceReceived === null ? EMPTY_VALUE : String(r.daysSinceReceived)}</td>
                <td>{orEmptyDash(r.status)}</td>
                <td>{orEmptyDash(r.substatus)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

// AB#ST-020, criteria 1-2 (FR-GDP-09): the column headers of the Non-Competing Continuations grid, in the specified order.
const NCC_HEADERS = ['Application Number', 'Alerts', 'Date Received', 'Days Since Received', 'Status', 'Substatus'];

// AB#ST-020, criteria 1-2 (FR-GDP-09): the Non-Competing Continuations of the grant (Grant Information). Open items come first
// (rows are already ordered). The toggle (?ncc=all) adds the completed items. Dates show as yyyy-mm-dd text; an empty value
// shows an en dash.
export function NccSection({
  grantId,
  rows,
  showAll,
  renderAlerts,
}: {
  grantId: number;
  rows: NccRow[];
  showAll: boolean;
  renderAlerts?: (alerts: string[]) => ReactNode;
}) {
  const openHref = `/grants/${grantId}?tab=info`;
  const allHref = `${openHref}&ncc=all`;
  return (
    <section aria-labelledby="ncc-title" id="ncc">
      <h2 id="ncc-title">Non-Competing Continuations</h2>
      {/* AB#ST-020, criterion 2: the toggle shows the completed items or hides them again. */}
      <p>
        <a id="ncc-toggle" href={showAll ? openHref : allHref}>{showAll ? 'Hide completed' : 'Show completed'}</a>
      </p>
      {rows.length === 0 ? (
        <NoItemsMessage />
      ) : (
        <table>
          <caption>{showAll ? 'All Non-Competing Continuations' : 'Open Non-Competing Continuations'}</caption>
          <thead>
            <tr>
              {NCC_HEADERS.map((h) => (
                <th scope="col" key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{orEmptyDash(r.applicationNumber)}</td>
                <td>{renderAlerts ? renderAlerts(r.alerts) : (r.alerts.join(', ') || EMPTY_VALUE)}</td>
                <td>{formatStoredDate(r.dateReceived) || EMPTY_VALUE}</td>
                <td>{r.daysSinceReceived === null ? EMPTY_VALUE : String(r.daysSinceReceived)}</td>
                <td>{orEmptyDash(r.status)}</td>
                <td>{orEmptyDash(r.substatus)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

// AB#PAM-10, criterion 4 (FR-GDP-10): a card of the Contacts tab (primary assignment cards and the grant associations' frame).
const CONTACT_CARD_STYLE = { border: '1px solid #c4c4c4', borderRadius: 4, padding: '0.5rem 0.75rem', minWidth: 200 } as const;

// AB#FIX-05, criterion 1 (FR-GDP-02): the Contacts tab of Grant Detail. AB#PAM-10, criterion 4 (FR-GDP-10): it shows the primary
// assignment cards, the upcoming and expired assignments grid (Status and Source), the grant associations, and then every grantor and
// recipient contact of the grant. Recipient contacts hold the recipient-side roles (RECIPIENT_CONTACT_ROLES); every other role is grantor staff.
export function GrantContactsSection({ assignments, view }: { assignments: Assignment[]; view?: GrantContactsView }) {
  const rows = sortAssignments(assignments);
  const primary = view?.primary ?? [];
  const upcomingExpired = view?.upcomingExpired ?? [];
  const associations = view?.associations ?? [];
  return (
    <>
      <section aria-labelledby="grant-primary-contacts-title" id="grant-primary-contacts">
        <h2 id="grant-primary-contacts-title">Primary Assignments</h2>
        {primary.length === 0 ? (
          <NoItemsMessage />
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {primary.map((a, i) => (
              <li key={`${i}-${a.role}-${a.name}-${a.email}`} className="contact-card" style={CONTACT_CARD_STYLE}>
                <strong>{orEmptyDash(a.role)}</strong>
                <div>{a.name.trim() === '' ? EMPTY_VALUE : <ContactLink name={a.name} email={a.email} role={a.role} />}</div>
                <div>{a.email.trim() === '' ? EMPTY_VALUE : <EmailLink address={a.email} />}</div>
                <div>{orEmptyDash(a.phone)}</div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {/* AB#PAM-10, criterion 4 (FR-GDP-10): the upcoming and expired assignments, with Status and Source. */}
      <section aria-labelledby="grant-upcoming-title" id="grant-upcoming">
        <h2 id="grant-upcoming-title">Upcoming and Expired Assignments</h2>
        {upcomingExpired.length === 0 ? (
          <NoItemsMessage />
        ) : (
          <table>
            <caption>Upcoming and expired assignments of the grant</caption>
            <thead>
              <tr>
                <th scope="col">Status</th>
                <th scope="col">Role</th>
                <th scope="col">Name</th>
                <th scope="col">Phone</th>
                <th scope="col">Email</th>
                <th scope="col">Start Date</th>
                <th scope="col">End Date</th>
                <th scope="col">Source</th>
              </tr>
            </thead>
            <tbody>
              {upcomingExpired.map((a, i) => (
                <tr key={`${i}-${a.role}-${a.name}-${a.email}`}>
                  <td>{a.status}</td>
                  <td>{orEmptyDash(a.role)}</td>
                  <td>{a.name.trim() === '' ? EMPTY_VALUE : <ContactLink name={a.name} email={a.email} role={a.role} />}</td>
                  <td>{orEmptyDash(a.phone)}</td>
                  <td>{a.email.trim() === '' ? EMPTY_VALUE : <EmailLink address={a.email} />}</td>
                  <td>{formatStoredDate(a.startDate) || EMPTY_VALUE}</td>
                  <td>{formatStoredDate(a.endDate) || EMPTY_VALUE}</td>
                  <td>{orEmptyDash(a.source)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {/* AB#PAM-10, criterion 4 (FR-GDP-10): the grant associations, the other grants of the grant's recipient. */}
      <section aria-labelledby="grant-associations-title" id="grant-associations">
        <h2 id="grant-associations-title">Grant Associations</h2>
        {associations.length === 0 ? (
          <NoItemsMessage />
        ) : (
          <table>
            <caption>Other grants of the same recipient</caption>
            <thead>
              <tr>
                <th scope="col">FAIN</th>
                <th scope="col">Program Office</th>
                <th scope="col">Status</th>
                <th scope="col">Project Period End</th>
              </tr>
            </thead>
            <tbody>
              {associations.map((g) => (
                <tr key={g.id}>
                  <th scope="row"><a href={grantDetailHref(g.id)}>{g.fain}</a></th>
                  <td>{orEmptyDash(g.programOffice)}</td>
                  <td>{orEmptyDash(g.status)}</td>
                  <td>{formatStoredDate(g.projectPeriodEnd ?? '') || EMPTY_VALUE}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {/* AB#PAM-10, round 2 (FR-GDP-10): the associations grid pages in SQL; the pager shows the total of all associations. */}
        {view !== undefined && view.associationsPaging !== undefined && (
          <Pager idPrefix="grant-assoc" label="Grant associations pages" total={view.associationsTotal} {...view.associationsPaging} />
        )}
      </section>
      <section aria-labelledby="grant-contacts-title" id="grant-contacts">
        <h2 id="grant-contacts-title">All Contacts</h2>
        {rows.length === 0 ? (
          <NoItemsMessage />
        ) : (
          <table>
          <caption>Grantor and recipient contacts of the grant</caption>
          <thead>
            <tr>
              <th scope="col">Contact Type</th>
              <th scope="col">Role</th>
              <th scope="col">Name</th>
              <th scope="col">Phone</th>
              <th scope="col">Email</th>
              <th scope="col">Start Date</th>
              <th scope="col">End Date</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a, i) => (
              <tr key={i}>
                <td>{parseRoles(a.role).some((r) => (RECIPIENT_CONTACT_ROLES as readonly string[]).includes(r)) ? 'Recipient' : 'Grantor'}</td>
                <td>{orEmptyDash(a.role)}</td>
                <td>{a.name.trim() === '' ? EMPTY_VALUE : <ContactLink name={a.name} email={a.email} role={a.role} />}</td>
                <td>{orEmptyDash(a.phone)}</td>
                <td>{a.email.trim() === '' ? EMPTY_VALUE : <EmailLink address={a.email} />}</td>
                <td>{orEmptyDash(a.startDate)}</td>
                <td>{orEmptyDash(a.endDate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      </section>
    </>
  );
}

// AB#FIX-05, criterion 2 (FR-GDP-03): the Grant Summary card data of the selected grant (empty values show an en dash).
function grantSummaryOf(g: GrantRow): GrantSummaryData {
  return {
    fain: g.fain,
    fundingOpportunityNumber: g.fundingOpportunityNumber ?? '',
    projectPeriodStart: g.projectPeriodStart ?? '',
    projectPeriodEnd: g.projectPeriodEnd ?? '',
    currentDocumentNumber: g.currentDocumentNumber ?? '',
    currentBudgetStart: g.currentBudgetStart ?? '',
    currentBudgetEnd: g.currentBudgetEnd ?? '',
  };
}

// The Grants page (By Grant), and Grant Detail (/grants/:id) when detail is set: the Filters form, the grid, paging,
// the column choice and export, the Assignments panel (By Grant) or the Grant Detail tabs with the right rail (Grant Detail).
export function ContactsByGrant({
  grants = [],
  filters = {},
  selected,
  assignments = [],
  selectedUpdatedAt = '',
  keyword = '',
  options = {},
  paging,
  columns,
  portfolios = {},
  columnPicker,
  savedFilters = [],
  assignmentsByGrant = new Map<number, Assignment[]>(),
  detail = false,
  filterNotice,
  saveOpen = false,
  alertsByGrant = new Map<number, string[]>(),
  paymentRequestAlerts = [],
  metricTiles,
  obligationCounts,
  obligation,
  tab = 'info',
  rail,
  ffrReports = [],
  ffrShowAll = false,
  paa = [],
  paaShowAll = false,
  ncc = [],
  nccShowAll = false,
  financialLines = [],
  financialFilter = 'active',
  financialSaved = false,
  history,
  grantContacts,
  notes = [],
  notesTotal,
  notesPaging,
  renderers = {},
  path = '/grants',
  contactsView = false,
  panelKeyword = '',
}: ContactsByGrantProps) {
  const pagingBase = pageParams(paging);
  // Grant Detail keeps its grant in the path; the By Grant view keeps the selected grant in the grant parameter.
  const basePath = detail && selected ? `/grants/${selected.id}` : path;
  const gridGrantId = detail ? undefined : selected?.id;
  const tabBase: Record<string, string> = detail ? { tab } : {};
  // AB#ST-009, criterion 4: the obligation bucket of the grid is kept by every link and form of the By Grant view.
  const obligationBase: Record<string, string> = !detail && obligation ? { obligation } : {};
  const hiddenFields: Record<string, string> = detail
    ? { tab }
    : { ...obligationBase, ...(selected ? { grant: String(selected.id) } : {}) };
  const shown = paging ? grants.slice(paging.win.start, paging.win.end) : grants;
  const rowHref = (id: number): string => (detail ? grantDetailHref(id) : `${path}${queryFor(filters, id, { ...pagingBase, ...obligationBase }, keyword)}`);
  const saveBack = `${basePath}${queryFor(filters, gridGrantId, { ...tabBase, ...pagingBase }, keyword)}`;
  const saveAsHref = `${basePath}${queryFor(filters, gridGrantId, { ...tabBase, ...pagingBase, saveFilter: '1' }, keyword)}`;
  const paymentAlertsNode = detail && selected && paymentRequestAlerts.length > 0 && renderers.paymentAlerts
    ? renderers.paymentAlerts(paymentRequestAlerts)
    : null;
  return (
    <main>
      {paymentAlertsNode}
      {/* AB#PAM-10, criterion 1 (FR-GDP-02): Grant Detail title "FAIN: {FAIN} | Grant Program: {program}". */}
      {/* AB#PAM-10, round 2: on Grant Detail the page header holds the title (left) and Send Email / Edit Grantor Assignment (top right). */}
      {detail && selected ? (
        <div style={DETAIL_HEADER_STYLE}>
          <h1 style={{ margin: 0 }}>{`FAIN: ${selected.fain} | Grant Program: ${orEmptyDash(selected.grantProgram)}`}</h1>
          <div style={DETAIL_ACTIONS_STYLE}>
            <GrantActionLinks grant={selected} />
          </div>
        </div>
      ) : contactsView ? (
        // AB#PAM-10, criterion 8: the action buttons sit at the top of the page (Add Recipient Contact at the top right).
        <div style={TOP_ACTIONS_STYLE}>
          <h1 style={{ margin: 0 }}>Contacts</h1>
          {isContactEditEnabled() && <a className="btn" href="/recipient-contacts/new">Add Recipient Contact</a>}
        </div>
      ) : (
        <h1>Grants</h1>
      )}
      {/* AB#ST-021, criterion 1 (FR-UI-08): on the Contacts By Grant page the BY GRANT, BY RECIPIENT and BY CONTACT tabs replace
          the sidebar links. The Grants page and Grant Detail (detail) have no tabs. */}
      {!detail && contactsView && (
        <ContactsViewTabs current="grant" />
      )}
      {/* AB#ST-017, criterion 1 (FR-UI-06): order of the Grants page is the five metric tiles, the Grant Obligation Period Breakdown
          card, then the All Grants card. The Contacts By Grant grid has no tiles or chart. */}
      {!detail && !contactsView && metricTiles !== undefined && renderers.metricTiles ? (
        <>
          <p>The metrics below are based on active grants. Hover over the data visualizations to view tooltips containing labels and their associated values.</p>
          {renderers.metricTiles(metricTiles)}
        </>
      ) : null}
      {/* AB#ST-009, criteria 1-4 (FR-GRT-02): the stacked bar of active grants by obligation period; a segment filters the grid. */}
      {!detail && !contactsView && obligationCounts !== undefined && renderers.obligationChart
        ? renderers.obligationChart({
            counts: obligationCounts,
            selected: obligation,
            hrefFor: (key) => `${path}${queryFor(filters, undefined, key ? { obligation: key } : {}, keyword)}`,
          })
        : null}
      {/* AB#ST-017, criterion 1 (FR-UI-06): the All Grants card follows the obligation period card. */}
      {/* AB#ST-012, criteria 1-2 (00-shared.md Side panel): with the Assignments panel open, the list and the panel sit side by side. */}
      {(() => {
        const listBlock = (
          <>
            <GrantFilterForm
              filters={filters}
              action={basePath}
              hiddenFields={hiddenFields}
              keyword={keyword}
              options={options}
              clearHref={`${basePath}?clear=1`}
              refreshHref={`${basePath}${queryFor(filters, gridGrantId, { ...pagingBase, ...obligationBase }, keyword)}`}
              savedFilters={savedFilters}
              savedFilterHref={(next) => `${basePath}${savedFilterQuery(next, keyword)}`}
              manageHref="/saved-filters"
              saveAsHref={saveAsHref}
              exportHref={`/grants/export${queryFor(filters, undefined, obligationBase, keyword)}`}
            />
            {saveOpen && <SaveFilterDialog returnTo={saveBack} notice={filterNotice} />}
            {filterNotice === 'saved' && <p role="status">Filter saved.</p>}
            <GrantsGrid
              caption="Grants"
              grants={shown}
              selectedId={selected?.id}
              rowHref={rowHref}
              columns={columns}
              portfolios={portfolios}
              assignmentsByGrant={assignmentsByGrant}
              alertsByGrant={alertsByGrant}
              renderAlerts={renderers.alerts}
              plainCells={contactsView}
            />
            {/* AB#ST-013, FR-GRID-03: paging controls and the count of the grants. */}
            {paging && <Pager idPrefix="grants" label="Grants pages" total={grants.length} {...paging} />}
            {/* AB#ST-015, FR-GRID-05: Show/Select Grid Columns under the grid (the grid's own saved choice). */}
            <GridColumnsPicker
              path={detail ? '/grants' : basePath}
              query={queryFor(filters, detail ? undefined : selected?.id, { ...pagingBase, ...obligationBase }, keyword)}
              checked={columnPicker?.checked}
              error={columnPicker?.error}
            />
          </>
        );
        // AB#ST-017, criterion 1: on the Grants page the list is the "All Grants" card (not on Grant Detail).
        const allGrantsCard = (body: ReactNode) => detail ? body : (
          <section aria-labelledby="all-grants-title" id="all-grants">
            <h2 id="all-grants-title">All Grants</h2>
            {body}
          </section>
        );
        // AB#PAM-10, round 2 (story: Grant Detail is its own record page): Grant Detail draws no grants list, filters or grid.
        if (detail) return null;
        if (!selected) return allGrantsCard(listBlock);
        return allGrantsCard(
          <div className="side-split">
            <div className="side-split-main">{listBlock}</div>
            <AssignmentsPanel
              selected={selected}
              assignments={assignments}
              selectedUpdatedAt={selectedUpdatedAt}
              closeHref={`${path}${queryFor(filters, undefined, { ...pagingBase, ...obligationBase }, keyword)}`}
              searchAction={path}
              listQuery={queryFor(filters, selected.id, { ...pagingBase, ...obligationBase }, keyword)}
              panelKeyword={panelKeyword}
              plainCells={contactsView}
            />
          </div>
        );
      })()}
      {detail && selected && (
        <section aria-labelledby="grant-detail-title" id="grant-detail">
          <h2 id="grant-detail-title">Grant Detail - {selected.fain}</h2>
          {/* AB#ST-007, criterion 2: the Last Updated date of the grant record. */}
          <p>Last Updated: {formatStoredDate(selectedUpdatedAt) || 'Not available'}</p>
          {/* AB#ST-013, criterion 1 (FR-GDP-02): the Grant Detail tabs. */}
          <nav aria-label="Grant Detail tabs">
            <ul>
              {GRANT_DETAIL_TABS.map((t) => (
                <li key={t.key}>
                  <a href={`/grants/${selected.id}?tab=${t.key}`} aria-current={tab === t.key ? 'page' : undefined}>{t.label}</a>
                </li>
              ))}
            </ul>
          </nav>
          <div style={RAIL_LAYOUT_STYLE}>
            <div style={RAIL_MAIN_STYLE}>
              {tab === 'info' && (
                <>
                  {/* AB#PAM-10, criterion 1 (FR-GDP-02): PAM Notes, a collapsible card of the grant's notes (grant_note). */}
                  <PamNotesSection notes={notes} total={notesTotal} paging={notesPaging} />
                  {/* AB#ST-017, criteria 1-7 (FR-GDP-06): the Financial Summary, its Active / All toggle, export and saved filter. */}
                  {renderers.financialSummary
                    ? renderers.financialSummary({
                        lines: financialLines,
                        filter: financialFilter,
                        hrefFor: (f) => `/grants/${selected.id}?tab=info&fin=${f}`,
                        exportHref: `/grants/${selected.id}/financial-summary/export?fin=${financialFilter}`,
                        saveAction: `/grants/${selected.id}/financial-summary/filter`,
                        saved: financialSaved,
                        renderAlerts: renderers.alerts,
                      })
                    : null}
                  <FfrReportsSection
                    grantId={selected.id}
                    reports={ffrReports}
                    showAll={ffrShowAll}
                    renderAlerts={renderers.alerts}
                  />
                  {/* AB#ST-019, criteria 1-2 (FR-GDP-08): the Post-Award Amendments grid with its completed-items toggle. */}
                  <PostAwardAmendmentsSection
                    grantId={selected.id}
                    rows={paa}
                    showAll={paaShowAll}
                    renderAlerts={renderers.alerts}
                  />
                  {/* AB#ST-020, criteria 1-2 (FR-GDP-09): the Non-Competing Continuations grid with its completed-items toggle. */}
                  <NccSection
                    grantId={selected.id}
                    rows={ncc}
                    showAll={nccShowAll}
                    renderAlerts={renderers.alerts}
                  />
                </>
              )}
              {/* AB#FIX-05, criterion 1 (FR-GDP-02): the Contacts tab (grantor and recipient contacts with their roles). */}
              {tab === 'contacts' && <GrantContactsSection assignments={assignments} view={grantContacts} />}
              {/* AB#ST-022, criteria 1-3 (FR-GDP-11): the History tab (event log with filters). */}
              {tab === 'history' && history !== undefined && renderers.history ? renderers.history(history) : null}
            </div>
            {/* AB#FIX-05, criterion 2 (FR-GDP-03): the right rail carries the Grant Summary card of the selected grant. */}
            {rail !== undefined && renderers.rail ? renderers.rail({ ...rail, summary: grantSummaryOf(selected) }, assignments) : null}
          </div>
        </section>
      )}
    </main>
  );
}
