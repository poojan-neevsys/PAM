import { GRANT_ROLES, filterValues } from './contactStore';
import { isAssignmentEditEnabled, isContactEditEnabled } from './featureFlags';
import { EmailLink } from './EmailLink';
import { ContactLink, grantDetailHref } from './RecordLinks';
import { formatStoredDate } from './dataFreshness';
import type { Assignment, GrantFilters, GrantRow } from './contactStore';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { Pager, pageParams } from './Pager';
import type { GridPaging } from './Pager';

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
}

// AB#ST-012, FR-GRID-02: each Grants filter is a multi-select (Grants Status is the grant's status field).
const FILTER_FIELDS: { name: keyof GrantFilters; label: string }[] = [
  { name: 'portfolio', label: 'Portfolio' },
  { name: 'region', label: 'Region' },
  { name: 'grantProgram', label: 'Grant Program' },
  { name: 'programOffice', label: 'Program Office' },
  { name: 'status', label: 'Grants Status' },
  { name: 'gms', label: 'GMS' },
  { name: 'gmo', label: 'GMO' },
  { name: 'po', label: 'PO' },
  { name: 'pao', label: 'PAO' },
  { name: 'ao', label: 'AO' },
  { name: 'pipd', label: 'PI/PD' },
];

// AB#ST-011, FR-GRID-01: placeholder of the keyword search box on the grids.
export const KEYWORD_PLACEHOLDER = 'Search using keywords...';

// AB#ST-011, criterion 2 (FR-GRID-01): keyword search over the Grants grid's searchable columns (FAIN and the names in each
// role column). Case-insensitive, matches part of a value; an empty keyword matches every grant.
export function matchesGrantKeyword(g: GrantRow, keyword: string): boolean {
  const needle = keyword.trim().toLowerCase();
  if (needle === '') return true;
  return [g.fain, ...GRANT_ROLES.flatMap((r) => g.people[r])].some((v) => v.toLowerCase().includes(needle));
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

export interface GrantsGridProps {
  caption: string;
  grants: GrantRow[];
  // The grant currently selected in the grid (its row is marked aria-selected).
  selectedId?: number;
  // Where the cells of a row link (the whole row is clickable; only the FAIN link is a tab stop).
  rowHref: (id: number) => string;
}

// The Grants grid: FAIN (opens Grant Detail) and one column per GRANT_ROLES role. Shared by By Grant and the
// Grant Program / Program Office / Portfolio record pages (AB#ST-010, criterion 2), so both show the same columns.
export function GrantsGrid({ caption, grants, selectedId, rowHref }: GrantsGridProps) {
  return (
    <table>
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">FAIN</th>
          {GRANT_ROLES.map((r) => (
            <th scope="col" key={r}>{r}</th>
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
            {GRANT_ROLES.map((r) => (
              <td key={r}>
                <a
                  href={rowHref(g.id)}
                  tabIndex={-1}
                  style={{ display: 'block', color: 'inherit', textDecoration: 'none' }}
                >
                  {/* AB#ST-008, criterion 1: no contact in this role shows an en dash. */}
                  {g.people[r].length === 0 ? EMPTY_VALUE : g.people[r].join(', ')}
                </a>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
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
export function GrantFilterForm({
  filters,
  action,
  hiddenFields = {},
  keyword = '',
  options = {},
  clearHref,
}: {
  filters: GrantFilters;
  action: string;
  hiddenFields?: Record<string, string>;
  keyword?: string;
  options?: Record<string, string[]>;
  clearHref: string;
}) {
  return (
    <form method="get" action={action} aria-label="Filters">
      {Object.entries(hiddenFields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {/* AB#ST-012, criterion 1: the form always sends status, so a status cleared by the user is not replaced by the defaults. */}
      <input type="hidden" name="status" value="" />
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
      <a id="grant-clear" href={clearHref}>Clear Filters</a>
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
}: {
  selected: GrantRow;
  assignments: Assignment[];
  selectedUpdatedAt: string;
  closeHref: string;
}) {
  return (
    <aside role="dialog" aria-labelledby="assignments-title" id="assignments-panel">
      <h2 id="assignments-title">Assignments - {selected.fain}</h2>
      {/* AB#ST-007, criterion 2: the Last Updated date of the grant record (yyyy-mm-dd). */}
      <p>Last Updated: {formatStoredDate(selectedUpdatedAt) || 'Not available'}</p>
      {isContactEditEnabled() && (
        <a href={`/recipient-contacts/new?grant=${selected.id}`}>Add Recipient Contact</a>
      )}{' '}
      {isAssignmentEditEnabled() && selected.gsModule === 'MGM' && (
        <>
          <a href={`/grants/${selected.id}/edit-assignment`}>Edit Grantor Assignment</a>{' '}
        </>
      )}
      <a href={`/send-email?grant=${selected.id}`}>Send Email</a>{' '}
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
      <a href={closeHref}>Close</a>
    </aside>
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
}: ContactsByGrantProps) {
  // AB#ST-013, FR-GRID-03: one page of the grants (all of them without paging).
  const shown = paging ? grants.slice(paging.win.start, paging.win.end) : grants;
  const base = pageParams(paging);
  return (
    <main>
      <h1>Contacts - By Grant</h1>
      <GrantFilterForm filters={filters} action="/grants" keyword={keyword} options={options} clearHref="/grants" />
      <GrantsGrid
        caption="Grants that are not closed"
        grants={shown}
        selectedId={selected?.id}
        rowHref={(id) => `/grants${queryFor(filters, id, base, keyword)}`}
      />
      {/* AB#ST-013, FR-GRID-03: paging controls and the count of the grants. */}
      {paging && (
        <Pager idPrefix="grants" label="Grants pages" total={grants.length} {...paging} />
      )}
      {selected && (
        <AssignmentsPanel
          selected={selected}
          assignments={assignments}
          selectedUpdatedAt={selectedUpdatedAt}
          closeHref={`/grants${queryFor(filters, undefined, base, keyword)}`}
        />
      )}
    </main>
  );
}
