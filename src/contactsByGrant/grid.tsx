import type { ReactNode } from 'react';
import { GRANT_ROLES } from '../contactStore';
import type { Assignment, GrantRole, GrantRow } from '../contactStore';
import { grantDetailHref, recipientDetailHref } from '../RecordLinks';
import { EMPTY_VALUE } from '../emptyValue';
import { NoItemsMessage } from '../Pager';
import { GRANT_GRID_OPTIONAL_COLUMNS, defaultGridColumnKeys } from '../gridColumns';
import { GridFilterSelect } from '../gridControls';
import { GRANT_NOT_REASSIGNABLE_TEXT, REASSIGNABLE_GS_MODULE } from '../EditGrantorAssignment';

export interface GrantsGridProps {
  caption: string;
  grants: GrantRow[];
  // AB#ST-030, criterion 1: the assignments of each grant (by grant id). Kept for callers; role cells show names only (AB#PAM-12, AC1).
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
  // AB#PAM-12, AC4 (07-grants.md): on the Grants page only the FAIN and the Recipient name are links; the other cells are plain
  // text and a row click opens nothing.
  plainCells?: boolean;
  // AB#PAM-14, G-CON-14: Contacts By Grant has no checkbox column.
  selectable?: boolean;
  // AB#PAM-14, U-08.3 (G-GRT-15, G-GRT-16, AC1-AC2, FR-GRID-04): the sorted column and direction (FAIN ascending by default), and
  // the link that sorts the grid by a column. Without sortHref the headers are plain text.
  sort?: GridSort;
  sortHref?: (key: string, dir: SortDir) => string;
}

export type SortDir = 'asc' | 'desc';
export interface GridSort {
  key: string;
  dir: SortDir;
}

// AB#PAM-14, U-08.3 (G-GRT-16): the Grants columns that can be sorted (FAIN is always sortable when sortHref is given).
const GRANTS_SORTABLE_KEYS: readonly string[] = ['recipient', 'grantProgram', 'programOffice', 'projectPeriod', 'status'];

// AB#PAM-14, U-08.3 (G-GRT-15, G-GRT-16, AC1-AC2): a sortable header. A click sorts ascending; a click on the sorted column
// (ascending) sorts descending. The sorted column shows a thin arrow (up when ascending, down when descending).
function SortHeader({ label, sortKey, sort, sortHref }: { label: string; sortKey: string; sort: GridSort; sortHref: (key: string, dir: SortDir) => string }) {
  const active = sort.key === sortKey;
  const next: SortDir = active && sort.dir === 'asc' ? 'desc' : 'asc';
  return (
    <th scope="col" aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
      <a href={sortHref(sortKey, next)}>{label}</a>
      {active && <span aria-hidden="true">{sort.dir === 'asc' ? ' ↑' : ' ↓'}</span>}
    </th>
  );
}

// AB#ST-017, FR-GRID-07 criterion 3: a role cell lists this many names; a longer list shows "show more".
const ROLE_CELL_NAME_LIMIT = 3;

// AB#ST-017, FR-GRID-07 criterion 2: the names of a role column, alphabetical.
function roleNames(g: GrantRow, key: string): string[] {
  return [...g.people[key as GrantRole]].sort((a, b) => a.localeCompare(b));
}

// AB#PAM-14, U-08.3 (G-GRT-17): a stored yyyy-mm-dd date as M/D/YYYY ("" when blank or not a date).
function usDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  return m ? `${Number(m[2])}/${Number(m[3])}/${m[1]}` : '';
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
      // AB#PAM-14, U-08.3 (G-GRT-17, AC4): the project period as start-end, M/D/YYYY.
      case 'projectPeriod': {
        const start = usDate(g.projectPeriodStart ?? '');
        const end = usDate(g.projectPeriodEnd ?? '');
        return start === '' && end === '' ? '' : `${start}-${end}`;
      }
      // AB#ST-010, AC4 (BR-GEN-01): the readable status. AB#PAM-14, U-08.3 (G-GRT-18, AC5): shown in uppercase ("OPEN").
      case 'status': return (g.status ?? '').toUpperCase();
      case 'region': return g.region;
      case 'gmmMgm': return g.gsModule;
      case 'budgetPeriod': return g.budgetPeriodEnd ?? '';
      default: return '';
    }
  })();
  return value.trim() === '' ? EMPTY_VALUE : value.trim();
}

// AB#PAM-12, AC1 (00-shared.md Grid): a role cell of the Grants grid shows the contact names only, one per line (no email or
// phone). An en dash for a role with no name.
function roleCellNames(g: GrantRow, key: string): ReactNode {
  const names = roleNames(g, key).slice(0, ROLE_CELL_NAME_LIMIT);
  if (names.length === 0) return EMPTY_VALUE;
  return names.map((name, i) => (
    <span key={i} className="grid-line">{name}</span>
  ));
}

// AB#PAM-12, AC3 (07-grants.md): the Grants page columns after the checkbox and FAIN columns, always in this order.
const GRANTS_PAGE_COLUMN_KEYS: readonly string[] = [
  'alerts', 'recipient', 'grantProgram', 'programOffice', 'projectPeriod', 'status', 'GMS', 'GMO', 'PO', 'PAO',
];

// The Grants grid: FAIN (opens Grant Detail) and the chosen columns (by default one column per GRANT_ROLES role).
// Shared by By Grant and the Grant Program / Program Office / Portfolio record pages (AB#ST-010, criterion 2), so both
// show the same columns.
export function GrantsGrid({
  caption, grants, selectedId, rowHref, columns = defaultGridColumnKeys(), portfolios = {},
  alertsByGrant = new Map<number, string[]>(), renderAlerts, plainCells = false, selectable = true,
  sort = { key: 'fain', dir: 'asc' }, sortHref,
}: GrantsGridProps) {
  // AB#ST-015, FR-GRID-05: the chosen columns, in grid order.
  // AB#PAM-12, AC3: the Grants page (plainCells) always shows its fixed columns in their order.
  // AB#PAM-12, AC3: the Grants page lists its fixed columns in the order of GRANTS_PAGE_COLUMN_KEYS, not the column list's order.
  const shown = plainCells
    ? GRANTS_PAGE_COLUMN_KEYS
        .map((key) => GRANT_GRID_OPTIONAL_COLUMNS.find((c) => c.key === key))
        .filter((c): c is (typeof GRANT_GRID_OPTIONAL_COLUMNS)[number] => c !== undefined)
    : GRANT_GRID_OPTIONAL_COLUMNS.filter((c) => columns.includes(c.key));
  return (
    <>
    <table>
      <caption>{caption}</caption>
      <thead>
        <tr>
          {/* AB#ST-018, AC1-AC2 (07-grants.md): the grid starts with a selection checkbox column, then FAIN. */}
          {selectable && <th scope="col"><input type="checkbox" id="select-all-grants" aria-label="Select all grants" /></th>}
          {sortHref ? (
            <SortHeader label="FAIN" sortKey="fain" sort={sort} sortHref={sortHref} />
          ) : (
            <th scope="col">FAIN</th>
          )}
          {shown.map((c) => (
            sortHref && GRANTS_SORTABLE_KEYS.includes(c.key) ? (
              <SortHeader key={c.key} label={c.label} sortKey={c.key} sort={sort} sortHref={sortHref} />
            ) : (
              <th scope="col" key={c.key}>{c.label}</th>
            )
          ))}
        </tr>
      </thead>
      <tbody>
        {grants.map((g) => (
          // AB#ST-022, criterion 1 (FR-UI-08): a click on the row (outside its own links) opens the Assignments panel of the grant.
          <tr
            key={g.id}
            aria-selected={selectedId === g.id}
            {...(plainCells ? {} : { 'data-open-panel': 'true', 'data-open-href': rowHref(g.id) })}
          >
            {/* AB#PAM-11, criterion 2 (N-03, AC2): only MGM grants can be ticked; the others show a disabled box with the reason. */}
            {selectable && <td>
              {g.gsModule === REASSIGNABLE_GS_MODULE ? (
                <input type="checkbox" data-grant-select value={g.id} aria-label={`Select grant ${g.fain}`} />
              ) : (
                <>
                  <input
                    type="checkbox"
                    data-grant-select
                    value={g.id}
                    aria-label={`Select grant ${g.fain}`}
                    aria-describedby={`grant-select-why-${g.id}`}
                    disabled
                    title={GRANT_NOT_REASSIGNABLE_TEXT}
                  />
                  <span id={`grant-select-why-${g.id}`} className="visually-hidden">{GRANT_NOT_REASSIGNABLE_TEXT}</span>
                </>
              )}
            </td>}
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
              // AB#PAM-12, AC4: on the Grants page the recipient name is a link to Recipient Detail; every other cell is plain text.
              if (plainCells && c.key === 'recipient') {
                const name = g.recipient.trim();
                return (
                  <td key={c.key}>
                    {name === '' ? EMPTY_VALUE : <a href={recipientDetailHref(name)}>{name}</a>}
                  </td>
                );
              }
              // AB#PAM-10, criterion 6: role cells are plain text (only FAIN is a link here); the row click opens the panel, which
              // lists every name of the role. AB#ST-017, criterion 3: a long list shows its first names, the panel shows the rest.
              return (
                <td key={c.key}>
                  {(GRANT_ROLES as readonly string[]).includes(c.key)
                    ? roleCellNames(g, c.key)
                    : gridCellText(g, c.key, portfolios, alertsByGrant.get(g.id) ?? [])}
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
  labels = {},
  search = false,
}: {
  name: string;
  label: string;
  selected: string[];
  options: string[];
  // AB#PAM-11, criterion 6 (AC6): the shown text of a value (for example "Name (email)" for a person); the value itself is sent.
  labels?: Record<string, string>;
  // AB#PAM-11, criterion 6 (AC6): a search box above the list (the people filters).
  search?: boolean;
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
      search={search}
      options={items.map((v) => ({ value: v, label: labels[v] ?? v }))}
    />
  );
}
