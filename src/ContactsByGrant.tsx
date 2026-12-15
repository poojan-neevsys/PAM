import { GRANT_ROLES, GRANT_STATUS_DEFAULTS, filterValues, parseRoles } from './contactStore';
import { isAssignmentEditEnabled, isContactEditEnabled } from './featureFlags';
import { EmailLink } from './EmailLink';
import { ContactLink, grantDetailHref } from './RecordLinks';
import { formatStoredDate } from './dataFreshness';
import type { Assignment, GrantFilters, GrantRole, GrantRow } from './contactStore';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { NoItemsMessage, Pager, pageParams } from './Pager';
import type { GridPaging } from './Pager';
import { GRANT_GRID_OPTIONAL_COLUMNS, defaultGridColumnKeys } from './gridColumns';
import { AlertBadges } from './PaymentRequestsQueue';
import { AlertCards, PaymentRequestAlertCards } from './PaymentRequestDetail';
import type { PaymentRequestAlertCardItem } from './PaymentRequestDetail';
import { GrantMetricTiles } from './GrantMetricTiles';
import type { GrantMetricTileData } from './grantMetricTiles';
import { GrantDetailRightRail } from './GrantDetailRightRail';
import type { GrantRailData } from './GrantDetailRightRail';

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
  // AB#ST-004, criterion 2 (BR-ALR-03): the active alerts of the selected grant, shown as alert cards on Grant Detail.
  selectedAlerts?: string[];
  // AB#ST-015, criterion 1 (FR-GDP-04): the payment request alert cards of the selected grant (Grant Detail only).
  paymentRequestAlerts?: PaymentRequestAlertCardItem[];
  // AB#ST-008, criteria 1-2 (FR-GRT-01): the metric tiles of the Grants page; not shown when not given.
  metricTiles?: GrantMetricTileData;
  // AB#ST-013, criterion 1 (FR-GDP-02): the Grant Detail tab shown (Grant Information when not given).
  tab?: GrantDetailTab;
  // AB#ST-016, criteria 1-3 (FR-GDP-05): the Grant Detail right rail data; shown on Grant Detail only.
  rail?: GrantRailData;
}

// AB#ST-016: the Grant Detail page is two columns (the content, then the right rail); the rail wraps below on narrow screens.
const RAIL_LAYOUT_STYLE = { display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-start' } as const;
const RAIL_MAIN_STYLE = { flex: '1 1 0', minWidth: 0 } as const;

// AB#ST-012, FR-GRID-02: each Grants filter is a multi-select (Grants Status is the grant's status field).
const FILTER_FIELDS: { name: keyof GrantFilters; label: string }[] = [
  { name: 'portfolio', label: 'Portfolio' },
  { name: 'region', label: 'Region' },
  { name: 'grantProgram', label: 'Grant Program' },
  { name: 'programOffice', label: 'Program Office' },
  // AB#ST-010, AC5 (FR-GRT-03): Recipient and GMM/MGM filters.
  { name: 'recipient', label: 'Recipient' },
  { name: 'gsModule', label: 'GMM/MGM' },
  { name: 'gms', label: 'GMS' },
  { name: 'gmo', label: 'GMO' },
  { name: 'po', label: 'PO' },
  { name: 'pao', label: 'PAO' },
  { name: 'ao', label: 'AO' },
  { name: 'pipd', label: 'PI/PD' },
  { name: 'status', label: 'Grants Status' },
  // AB#ST-010, AC5 (FR-GRT-03): Project End Date and Alert filters.
  { name: 'projectEnd', label: 'Project End Date' },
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
  alertsByGrant = new Map<number, string[]>(),
}: GrantsGridProps) {
  // AB#ST-015, FR-GRID-05: the chosen columns, in grid order.
  const shown = GRANT_GRID_OPTIONAL_COLUMNS.filter((c) => columns.includes(c.key));
  return (
    <>
    <table>
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">FAIN</th>
          {shown.map((c) => (
            <th scope="col" key={c.key}>{c.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {grants.map((g) => (
          <tr key={g.id} aria-selected={selectedId === g.id}>
            {/* AB#ST-003, criterion 1: the FAIN opens Grant Detail. */}
            <th scope="row">
              <a href={grantDetailHref(g.id)}>{g.fain}</a>
            </th>
            {/* Every cell links to the panel so the whole row is clickable; only the FAIN link is a tab stop,
                keeping keyboard navigation simple. */}
            {shown.map((c) => {
              // AB#ST-004, criterion 1 (BR-ALR-02) / AB#ST-010, AC1: the Alerts column has one colored badge per active alert, in display order.
              if (c.key === 'alerts') {
                return (
                  <td key={c.key}>
                    <AlertBadges alerts={alertsByGrant.get(g.id) ?? []} />
                  </td>
                );
              }
              // AB#ST-017, criterion 3: a long list of names gets a "show more" link (the row's panel lists every name).
              const hasMore = (GRANT_ROLES as readonly string[]).includes(c.key) && roleNames(g, c.key).length > ROLE_CELL_NAME_LIMIT;
              return (
                <td key={c.key}>
                  <a
                    href={rowHref(g.id)}
                    tabIndex={-1}
                    style={{ display: 'block', color: 'inherit', textDecoration: 'none' }}
                  >
                    {(GRANT_ROLES as readonly string[]).includes(c.key)
                      ? roleContactCellText(g, c.key, assignmentsByGrant.get(g.id) ?? [])
                      : gridCellText(g, c.key, portfolios, alertsByGrant.get(g.id) ?? [])}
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
  const id = `filter-${name}`;
  const items = [...new Set([...options, ...selected])];
  return (
    <p>
      <label htmlFor={id}>{label}</label>{' '}
      <select id={id} name={name} multiple defaultValue={selected}>
        {items.map((v) => (
          <option key={v} value={v}>{v}</option>
        ))}
      </select>
    </p>
  );
}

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
}: {
  filters: GrantFilters;
  action: string;
  hiddenFields?: Record<string, string>;
  keyword?: string;
  options?: Record<string, string[]>;
  clearHref: string;
  refreshHref?: string;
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
          <li>
            <a id="grant-clear" href={clearHref}>Clear Filters</a>
          </li>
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
      {/* AB#ST-011, criterion 1 (FR-GRID-01): the keyword search box and its placeholder. */}
      <p>
        <label htmlFor="filter-q">Keyword</label>{' '}
        <input
          id="filter-q"
          name="q"
          type="text"
          maxLength={100}
          placeholder={KEYWORD_PLACEHOLDER}
          defaultValue={keyword}
        />
      </p>
      {FILTER_FIELDS.map((f) => (
        <MultiFilterSelect
          key={f.name}
          name={f.name}
          label={f.label}
          selected={filterValues(filters[f.name])}
          options={options[f.name] ?? []}
        />
      ))}
      <button type="submit">Apply filters</button>{' '}
      {refreshHref !== undefined && (
        <>
          {' '}
          <a id="grid-refresh" href={refreshHref}>
            <span aria-hidden="true">&#x27F3;</span> Refresh
          </a>
        </>
      )}
    </form>
  );
}

// The Assignments pop-out panel of the selected grant. Shared by By Grant and the record pages (AB#ST-010, criterion 2).
// closeHref is the page the Close link returns to (the same filters, without the selected grant).
export function AssignmentsPanel({
  selected,
  assignments,
  selectedUpdatedAt,
  closeHref,
  showActions = true,
}: {
  selected: GrantRow;
  assignments: Assignment[];
  selectedUpdatedAt: string;
  closeHref: string;
  // AB#ST-012: Grant Detail shows these actions in its header instead, so the panel leaves them out there.
  showActions?: boolean;
}) {
  return (
    <aside role="dialog" aria-labelledby="assignments-title" id="assignments-panel">
      <h2 id="assignments-title">Assignments - {selected.fain}</h2>
      {/* AB#ST-007, criterion 2: the Last Updated date of the grant record (yyyy-mm-dd). */}
      <p>Last Updated: {formatStoredDate(selectedUpdatedAt) || 'Not available'}</p>
      {showActions && (
        <>
          {isContactEditEnabled() && (
            <>
              <a href={`/recipient-contacts/new?grant=${selected.id}`}>Add Recipient Contact</a>{' '}
            </>
          )}
          {isAssignmentEditEnabled() && selected.gsModule === 'MGM' && (
            <>
              <a href={`/grants/${selected.id}/edit-assignment`}>Edit Grantor Assignment</a>{' '}
            </>
          )}
          <a href={`/send-email?grant=${selected.id}`}>Send Email</a>{' '}
        </>
      )}
      <a
        href={`/grants/${selected.id}/export`}
        aria-label="Export assignments"
        title="Export"
      >
        <span aria-hidden="true">&#x2B07;</span> Export
      </a>
      <table>
        <thead>
          <tr>
            <th scope="col">Role</th>
            <th scope="col">Name</th>
            <th scope="col">Phone</th>
            <th scope="col">Email</th>
            <th scope="col">Start Date</th>
            <th scope="col">End Date</th>
          </tr>
        </thead>
        <tbody>
          {assignments.map((a, i) => (
            <tr key={i}>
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
      {/* MSG-07 / ST-009, criterion 1: an assignments grid with no rows shows "No items available". */}
      {assignments.length === 0 && <NoItemsMessage />}
      <a href={closeHref}>Close</a>
    </aside>
  );
}

// AB#ST-013, criterion 1 (FR-GDP-02): the Grant Detail tabs. Grant Information (default), Contacts and History; the Notes
// tab is out of scope.
export type GrantDetailTab = 'info' | 'contacts' | 'history';

export const GRANT_DETAIL_TABS: { key: GrantDetailTab; label: string }[] = [
  { key: 'info', label: 'Grant Information' },
  { key: 'contacts', label: 'Contacts' },
  { key: 'history', label: 'History' },
];

// AB#ST-013, criterion 1: a missing or unknown tab value is the default tab (Grant Information).
export function parseGrantDetailTab(value: string | null): GrantDetailTab {
  return value === 'contacts' || value === 'history' ? value : 'info';
}

// AB#ST-013, criterion 1: the tab links of Grant Detail (?tab=); the selected tab is marked with aria-current.
// The current query (filters, keyword, paging) is carried into each tab link; only the tab parameter is replaced.
export function GrantDetailTabs({ grantId, tab, query = '' }: { grantId: number; tab: GrantDetailTab; query?: string }) {
  return (
    <nav className="view-tabs" aria-label="Grant Detail sections">
      {GRANT_DETAIL_TABS.map((t) => (
        <a
          key={t.key}
          href={gridHref(`/grants/${grantId}`, query, { tab: t.key })}
          className={t.key === tab ? 'active' : undefined}
          aria-current={t.key === tab ? 'page' : undefined}
        >
          {t.label}
        </a>
      ))}
    </nav>
  );
}

// AB#ST-013, criterion 1: the Contacts tab lists the grant's assignments; the History tab shows the grant's Last Updated
// date (PAM keeps no grant history events, so the History tab has none to list).
function GrantDetailTabPanel({
  tab,
  assignments,
  selectedUpdatedAt,
}: {
  tab: GrantDetailTab;
  assignments: Assignment[];
  selectedUpdatedAt: string;
}) {
  if (tab === 'contacts') {
    return (
      <section aria-labelledby="grant-contacts-title">
        <h2 id="grant-contacts-title">Contacts</h2>
        <table>
          <thead>
            <tr>
              <th scope="col">Role</th>
              <th scope="col">Name</th>
              <th scope="col">Phone</th>
              <th scope="col">Email</th>
              <th scope="col">Start Date</th>
              <th scope="col">End Date</th>
            </tr>
          </thead>
          <tbody>
            {assignments.map((a, i) => (
              <tr key={i}>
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
        {assignments.length === 0 && <NoItemsMessage />}
      </section>
    );
  }
  return (
    <section aria-labelledby="grant-history-title">
      <h2 id="grant-history-title">History</h2>
      <p>Last Updated: {formatStoredDate(selectedUpdatedAt) || 'Not available'}</p>
      <NoItemsMessage />
    </section>
  );
}

// AB#ST-012, FR-GDP-01 (BR-GEN-08): the Grant Detail header. The title is the FAIN; the actions are at the top right and
// shown on every Grant Detail tab. Send Email is always offered. Add Recipient Contact follows pam.feature.contactEdit
// (AC2, FR-CON-00). Edit Grantor Assignment follows pam.feature.assignmentEdit (AC2, FR-ASG-00) and is for MGM grants only
// (AC2 / BR-GEN-08: GMM assignments come from GrantSolutions and cannot be edited in PAM).
export function GrantDetailHeader({ grant }: { grant: GrantRow }) {
  return (
    <div id="grant-header" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
      <h1>{grant.fain}</h1>
      <div role="group" aria-label="Grant actions" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 }}>
        <a href={`/send-email?grant=${grant.id}`}>Send Email</a>
        {isContactEditEnabled() && <a href={`/recipient-contacts/new?grant=${grant.id}`}>Add Recipient Contact</a>}
        {isAssignmentEditEnabled() && grant.gsModule === 'MGM' && (
          <a href={`/grants/${grant.id}/edit-assignment`}>Edit Grantor Assignment</a>
        )}
      </div>
    </div>
  );
}

// AB#ST-014, criterion 2 (FR-GDP-03): the grant's USASpending award page opens from the card's USA Spending link (a new tab).
// The award page is /award/<generated unique award id>; for a grant that id is ASST_NON_<FAIN>_<awarding agency code>.
// Assumption: the awarding agency code of ACF grants is 7530 (the ACF sub-tier code); confirm it before relying on the link.
const USASPENDING_AWARD_URL = 'https://www.usaspending.gov/award/';
const USASPENDING_AWARDING_AGENCY_CODE = '7530';

// AB#ST-014, criterion 1: a period as "start – end"; a date PAM does not hold shows an en dash.
function periodText(start: string, end: string): string {
  const s = start.trim();
  const e = end.trim();
  if (s === '' && e === '') return EMPTY_VALUE;
  return `${s || EMPTY_VALUE} – ${e || EMPTY_VALUE}`;
}

// AB#ST-014, FR-GDP-03 / criteria 1-2: the Grant Summary card of Grant Information (Grant Detail). Fields PAM does not hold
// show an en dash. The current document and its PMS budget period come from the grant's budget rows; Last Updated is the
// grant record's last change (yyyy-mm-dd). USA Spending opens in a new tab.
export function GrantSummaryCard({ grant, portfolio, lastUpdated }: { grant: GrantRow; portfolio: string; lastUpdated: string }) {
  const fain = grant.fain.trim();
  return (
    <section aria-labelledby="grant-summary-title" id="grant-summary">
      <h2 id="grant-summary-title">Grant Summary</h2>
      <dl>
        <dt>FAIN</dt>
        <dd>{orEmptyDash(grant.fain)}</dd>
        <dt>Current Document Number</dt>
        <dd>{orEmptyDash(grant.currentDocumentNumber)}</dd>
        <dt>Current PMS Budget Period</dt>
        <dd>{periodText(grant.currentBudgetStart ?? '', grant.currentBudgetEnd ?? '')}</dd>
        <dt>Overall Project Period</dt>
        <dd>{periodText(grant.projectPeriodStart ?? '', grant.projectPeriodEnd ?? '')}</dd>
        <dt>GS Module</dt>
        <dd>{orEmptyDash(grant.gsModule)}</dd>
        <dt>Grant Program</dt>
        <dd>{orEmptyDash(grant.grantProgram)}</dd>
        <dt>ACF Program Office</dt>
        <dd>{orEmptyDash(grant.programOffice)}</dd>
        <dt>OGM Portfolio</dt>
        <dd>{orEmptyDash(portfolio)}</dd>
        <dt>Funding Opportunity Number</dt>
        <dd>{orEmptyDash(grant.fundingOpportunityNumber)}</dd>
        <dt>ACF Region</dt>
        <dd>{orEmptyDash(grant.region)}</dd>
        <dt>USA Spending</dt>
        <dd>
          {fain === '' ? EMPTY_VALUE : (
            <a
              href={`${USASPENDING_AWARD_URL}${encodeURIComponent(`ASST_NON_${fain}_${USASPENDING_AWARDING_AGENCY_CODE}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="USA Spending (opens in a new tab)"
            >
              USA Spending
            </a>
          )}
        </dd>
        <dt>Last Updated</dt>
        <dd>{formatStoredDate(lastUpdated) || 'Not available'}</dd>
      </dl>
    </section>
  );
}

// AB#ST-015, FR-GRID-05: a link to the grid's page (path) with the given query parameters added (the grid's own query is kept).
function gridHref(path: string, query: string, extra: Record<string, string> = {}): string {
  const p = new URLSearchParams(query.replace(/^\?/, ''));
  for (const [k, v] of Object.entries(extra)) p.set(k, v);
  const s = p.toString();
  return `${path}${s ? `?${s}` : ''}`;
}

// AB#ST-015, FR-GRID-05: the "Show/Select Grid Columns" link under the grid, and the checklist it opens (?columns=edit).
// path is the grid's page (/grants, or a record page's path). Select All and Select Default only pre-check the checklist;
// the choice is saved by Save columns (POST /grants/columns).
// AB#ST-015, AC4: the FAIN link column is always shown and cannot be unchecked, so a choice with no other column is saved.
export function GridColumnsPicker({
  query,
  checked,
  error = false,
  path = '/grants',
}: {
  query: string;
  checked?: string[];
  error?: boolean;
  path?: string;
}) {
  if (checked === undefined) {
    return (
      <p>
        <a href={gridHref(path, query, { columns: 'edit' })}>Show/Select Grid Columns</a>
      </p>
    );
  }
  return (
    <section aria-labelledby="columns-title" id="columns-panel">
      <h2 id="columns-title">Show/Select Grid Columns</h2>
      {error && (
        <p role="alert" id="columns-error">
          Deselecting all columns is not allowed. Select at least one column.
        </p>
      )}
      <p>
        <a href={gridHref(path, query, { columns: 'edit', pick: 'all' })}>Select All</a>{' '}
        <a href={gridHref(path, query, { columns: 'edit', pick: 'default' })}>Select Default</a>
      </p>
      <form method="post" action="/grants/columns">
        <input type="hidden" name="returnTo" value={`${path}${query}`} />
        <fieldset>
          <legend>Columns</legend>
          <p>
            <label>
              <input type="checkbox" defaultChecked disabled /> FAIN (always shown)
            </label>
          </p>
          {GRANT_GRID_OPTIONAL_COLUMNS.map((c) => (
            <p key={c.key}>
              <label>
                <input type="checkbox" name="col" value={c.key} defaultChecked={checked.includes(c.key)} /> {c.label}
              </label>
            </p>
          ))}
        </fieldset>
        <button type="submit">Save columns</button>{' '}
        <a href={gridHref(path, query)}>Cancel</a>
      </form>
    </section>
  );
}

// AB#ST-023, criteria 1-2 (FR-FLT-05): the "Save filter" form of Grant Detail. The name is a visible labelled field; the
// current filters travel as returnTo (the grid's own page URL), and the server saves them under the name (POST /saved-filters/save).
// A saved filter then shows as a chip in the "Filters" row. Messages are announced (role="status" / role="alert").
// AB#ST-019, VAL-22: the messages of a refused save (empty or over 100 characters; a name the user already has on this grid).
export const DUPLICATE_SAVED_FILTER_MESSAGE = 'A filter with this name already exists';

export function SaveFilterForm({ returnTo, notice }: { returnTo: string; notice?: 'saved' | 'saveError' | 'duplicate' }) {
  const refused = notice === 'saveError' || notice === 'duplicate';
  return (
    <section aria-labelledby="save-filter-title" id="save-filter">
      <h2 id="save-filter-title">Save Filters As…</h2>
      {/* AB#ST-019, MSG-03: the saved filter appears as a chip in the Filters row; no pop-up. */}
      {notice === 'saved' && <p role="status">Filter saved. It is listed in the Filters row above.</p>}
      <form method="post" action="/saved-filters/save">
        <input type="hidden" name="returnTo" value={returnTo} />
        {refused && (
          <p role="alert" id="save-filter-error">
            {notice === 'duplicate' ? DUPLICATE_SAVED_FILTER_MESSAGE : 'Enter a filter name of up to 100 characters.'}
          </p>
        )}
        <p>
          <label htmlFor="save-filter-name">Filter name</label>{' '}
          <input
            id="save-filter-name"
            name="name"
            type="text"
            maxLength={100}
            required
            aria-invalid={refused ? true : undefined}
            aria-describedby={refused ? 'save-filter-error' : undefined}
          />
        </p>
        {/* AB#ST-031, criterion 3 / AB#ST-019, FR-FLT-01: "Set as Default" makes the saved filter the user's default. */}
        <p>
          <label>
            <input type="checkbox" name="makeDefault" value="1" /> Set as Default
          </label>
        </p>
        <button type="submit">Save filter</button>
      </form>
    </section>
  );
}

// ST-002 AC1-AC4: By Grant view with an Assignments pop-out panel.
export function ContactsByGrant({
  grants = [],
  filters = {},
  selected,
  assignments = [],
  selectedUpdatedAt = '',
  keyword = '',
  options = {},
  paging,
  columns = defaultGridColumnKeys(),
  portfolios = {},
  columnPicker,
  savedFilters = [],
  detail = false,
  filterNotice,
  assignmentsByGrant = new Map<number, Assignment[]>(),
  alertsByGrant = new Map<number, string[]>(),
  selectedAlerts = [],
  paymentRequestAlerts = [],
  saveOpen = false,
  metricTiles,
  tab = 'info',
  rail,
}: ContactsByGrantProps) {
  // AB#ST-013, FR-GRID-03: one page of the grants (all of them without paging).
  const shown = paging ? grants.slice(paging.win.start, paging.win.end) : grants;
  const base = pageParams(paging);
  // AB#ST-015, FR-GRID-05: the grid's current query (filters, page, keyword and selected grant) for the column picker.
  const query = queryFor(filters, selected?.id, base, keyword);
  // AB#ST-023, criterion 1 (FR-FLT-05): on Grant Detail the Filters form, its Clear/Refresh links and the saved-filter chips
  // submit to /grants/:id, so the selected grant stays open. The By Grant view keeps /grants.
  const basePath = detail && selected ? `/grants/${selected.id}` : '/grants';
  const filterQuery = queryFor(filters, detail ? undefined : selected?.id, base, keyword);
  // AB#ST-013, criterion 1 (FR-GDP-02): the tab links keep the Grant Detail filters, keyword and paging; only ?tab= changes.
  const tabQuery = queryFor(filters, undefined, base, keyword);
  // AB#ST-016, criteria 1-3 (FR-GDP-05): the right rail of Grant Detail (every tab); it is not shown on the By Grant view.
  const railPanel = detail && selected && rail ? <GrantDetailRightRail rail={rail} assignments={assignments} /> : null;
  const layoutStyle = railPanel ? RAIL_LAYOUT_STYLE : undefined;
  const mainStyle = railPanel ? RAIL_MAIN_STYLE : undefined;
  // AB#ST-013, criterion 1 (FR-GDP-02): the Contacts and History tabs of Grant Detail show their own content, not the grid.
  if (detail && selected && tab !== 'info') {
    return (
      <main>
        <div style={layoutStyle}>
          <div style={mainStyle}>
            <GrantDetailHeader grant={selected} />
            {/* AB#ST-015, criterion 1 (FR-GDP-04): payment request alert cards at the top of Grant Detail. */}
            {paymentRequestAlerts.length > 0 && (
              <div id="grant-payment-request-alerts">
                <PaymentRequestAlertCards items={paymentRequestAlerts} />
              </div>
            )}
            <GrantDetailTabs grantId={selected.id} tab={tab} query={tabQuery} />
            <GrantDetailTabPanel tab={tab} assignments={assignments} selectedUpdatedAt={selectedUpdatedAt} />
          </div>
          {railPanel}
        </div>
      </main>
    );
  }
  return (
    <main>
      <div style={layoutStyle}>
      <div style={mainStyle}>
      {/* AB#ST-012, FR-GDP-01: Grant Detail titles the page with the FAIN and shows the header actions. */}
      {detail && selected ? <GrantDetailHeader grant={selected} /> : <h1>Contacts - By Grant</h1>}
      {/* AB#ST-015, criterion 1 (FR-GDP-04): payment request alert cards at the top of Grant Detail. */}
      {detail && selected && paymentRequestAlerts.length > 0 && (
        <div id="grant-payment-request-alerts">
          <PaymentRequestAlertCards items={paymentRequestAlerts} />
        </div>
      )}
      {/* AB#ST-013, criterion 1 (FR-GDP-02): Grant Information (default), Contacts and History tabs on Grant Detail. */}
      {detail && selected && <GrantDetailTabs grantId={selected.id} tab={tab} query={tabQuery} />}
      {/* AB#ST-014, criteria 1-2 (FR-GDP-03): the Grant Summary card on the Grant Information tab of Grant Detail. */}
      {detail && selected && tab === 'info' && (
        <GrantSummaryCard grant={selected} portfolio={portfolios[selected.id] ?? ''} lastUpdated={selectedUpdatedAt} />
      )}
      {/* AB#ST-008, criteria 1-2 (FR-GRT-01): the Grants metric tiles, with the 30-day trend on each alert tile. */}
      {metricTiles && <GrantMetricTiles tiles={metricTiles} />}
      {/* AB#ST-004, criterion 2 (BR-ALR-03): on Grant Detail the selected grant's alerts are shown as alert cards. */}
      {detail && selected && selectedAlerts.length > 0 && (
        <div id="grant-alerts">
          <AlertCards alerts={selectedAlerts} />
        </div>
      )}
      <GrantFilterForm
        filters={filters}
        action={basePath}
        keyword={keyword}
        options={options}
        clearHref={`${basePath}?clear=1`}
        refreshHref={`${basePath}${filterQuery}`}
        savedFilters={savedFilters}
        savedFilterHref={(next) => `${basePath}${savedFilterQuery(next, keyword)}`}
        manageHref="/saved-filters"
        saveAsHref={`${basePath}${filterQuery}${filterQuery === '' ? '?' : '&'}saveFilter=1`}
      />
      {/* AB#ST-023, criteria 1-2 (FR-FLT-05): "Save filter" on Grant Detail saves the current filters under a name. */}
      {/* AB#ST-019, FR-FLT-01: "Save Filters As…" opens the same dialog on the By Grant view (?saveFilter=1). */}
      {((detail && selected) || saveOpen) && (
        <SaveFilterForm returnTo={`${basePath}${filterQuery}`} notice={filterNotice} />
      )}
      {/* ST-011, ST-011-AC1 (FR-GRT-04): "Edit Assignment" above the grid is always offered on the Grants page. It opens the
          assignment editor (FR-ASG-01) for the selected grant; the editor route itself enforces pam.feature.assignmentEdit
          (FR-ASG-00) and the MGM rule. With no grant selected, the action stays visible and asks the user to select one. */}
      {/* AB#ST-012, FR-GDP-01 / BR-GEN-08: on Grant Detail the Edit Grantor Assignment action is in the header (MGM grants only,
          and only while pam.feature.assignmentEdit is on), so this grid link is not shown there. */}
      {!(detail && selected) && (
        <p>
          <a id="grid-edit-assignment" href={selected ? `/grants/${selected.id}/edit-assignment` : `/grants${filterQuery}`}>
            Edit Assignment
          </a>
          {!selected && <> Select a grant in the grid to edit its assignment.</>}
        </p>
      )}
      <GrantsGrid
        caption="Grants that are not closed"
        grants={shown}
        selectedId={selected?.id}
        rowHref={(id) => `/grants${queryFor(filters, id, base, keyword)}`}
        columns={columns}
        portfolios={portfolios}
        assignmentsByGrant={assignmentsByGrant}
        alertsByGrant={alertsByGrant}
      />
      {/* AB#ST-013, FR-GRID-03: paging controls and the count of the grants. */}
      {paging && (
        <Pager idPrefix="grants" label="Grants pages" total={grants.length} {...paging} />
      )}
      {/* AB#ST-015, FR-GRID-05: Show/Select Grid Columns under the grid. */}
      <GridColumnsPicker query={query} checked={columnPicker?.checked} error={columnPicker?.error} />
      {/* AB#ST-025, criteria 1-4 (FR-EXP-01): the Export icon downloads the rows that match the search and filters (every page). */}
      <p>
        <a
          id="grid-export"
          href={`/grants/export${queryFor(filters, undefined, {}, keyword)}`}
          aria-label="Export grants to Excel"
          title="Export to Excel"
        >
          <span aria-hidden="true">&#x2B07;</span> Export
        </a>
      </p>
      {selected && (
        <AssignmentsPanel
          selected={selected}
          assignments={assignments}
          selectedUpdatedAt={selectedUpdatedAt}
          closeHref={`/grants${queryFor(filters, undefined, base, keyword)}`}
          showActions={!(detail && selected)}
        />
      )}
      </div>
      {railPanel}
      </div>
    </main>
  );
}
