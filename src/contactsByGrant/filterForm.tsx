import { GRANT_STATUS_DEFAULTS, filterValues } from '../contactStore';
import type { GrantFilters } from '../contactStore';
import { FilterDateRange, FilterIconButtons, FilterSearchBox } from '../gridControls';
import { FILTER_FIELDS, PROJECT_END_FIELD, SavedFilter } from './filters';
import type { FilterField } from './filters';
import { MultiFilterSelect } from './grid';

// AB#PAM-14, criteria 1-4 (G-GRT-06, AC1-AC4): row one is the keyword search (wider), three boxes and the icon buttons at its
// end. Rows two to four hold four equal boxes per row (a 4-column grid). Row one holds the search and the first three filters.
const FILTER_ROW_ONE_BOXES = 3;
const FILTER_ROW_STYLE = { display: 'flex', alignItems: 'flex-start', gap: 6, marginBottom: 6 } as const;
const FILTER_GRID_STYLE = {
  display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6, marginBottom: 6, minWidth: 0,
} as const;
const FILTER_SEARCH_CELL_STYLE = { flex: '1.5 1 0', minWidth: 0 } as const;
const FILTER_ROW_ONE_BOX_STYLE = { flex: '1 1 0', minWidth: 0 } as const;
// AB#PAM-14, U-09.2 G-CON-10: the Contacts By Grant bar rows are grids of equal cells (the columns are set per row).
const CONTACTS_BAR_STYLE = { display: 'grid', gap: 6, marginBottom: 6, alignItems: 'start', minWidth: 0 } as const;

// AB#PAM-14, criterion 7 (G-GRT-07, AC5): the status text of a value, shown in the box: "Reopened" reads "Re-opened" (Appian).
const STATUS_LABELS: Record<string, string> = { Reopened: 'Re-opened' };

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
  labels = {},
  fields = FILTER_FIELDS,
  clearHref,
  refreshHref,
  manageHref,
  saveAsHref,
  exportHref,
  contactsView = false,
  panelOpen = false,
}: {
  filters: GrantFilters;
  action: string;
  hiddenFields?: Record<string, string>;
  keyword?: string;
  options?: Record<string, string[]>;
  // AB#PAM-11, criterion 6 (AC6): the shown text of a value by filter (for the people filters, "Name (email)").
  labels?: Record<string, Record<string, string>>;
  // AB#PAM-11, criterion 6 (AC6): the filters of the page, in the page's order (default: the Grants filters).
  fields?: FilterField[];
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
  // AB#PAM-14, U-09.2 G-CON-10: the Contacts By Grant bar layout (contactsView) and whether its Assignments panel is open.
  contactsView?: boolean;
  panelOpen?: boolean;
}) {
  return (
    <form method="get" action={action} aria-label="Filters">
      {Object.entries(hiddenFields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {/* AB#ST-012, criterion 1: the form always sends status, so a status cleared by the user is not replaced by the defaults. */}
      <input type="hidden" name="status" value="" />
      {/* AB#PAM-14, criteria 15-16 (G-GRT-09, G-GRT-10): no saved-filter chip row and no Save Filters As… / Manage My Filters
          links above the filter bar; they live in the Saved filters menu of the icon row. AB#ST-006, criteria 1-3 (FR-UI-02, 00-shared.md Filter bar): row one holds the keyword search (SEARCH button), the
          filter boxes and, at its end, the Export, Saved filters and Refresh icon buttons. AB#ST-011, criterion 1 (FR-GRID-01):
          the keyword travels as "q". */}
      {/* AB#PAM-14, criterion 1-4 (G-GRT-06): row one = search (wider) + three boxes + icons; rows two to four = four equal boxes. */}
      {(() => {
        const cells = fields.map((f) => (
          f.name === PROJECT_END_FIELD ? (
            // AB#PAM-14, criterion 7 (G-GRT-07, AC5): Project End Date is one date range box, "PROJECT END DATE | Any - Any".
            <FilterDateRange
              key={f.name}
              label={f.label}
              fromId="filter-projectEndFrom"
              fromName="projectEndFrom"
              from={filters.projectEndFrom ?? ''}
              toId="filter-projectEndTo"
              toName="projectEndTo"
              to={filters.projectEndTo ?? ''}
            />
          ) : (
            <MultiFilterSelect
              key={f.name}
              name={f.name}
              label={f.label}
              // AB#ST-018, AC1 (07-grants.md): with no Status chosen (status not in the query) the grid applies the default
              // statuses, so the STATUS control shows them too. An explicitly empty Status (an empty list) shows nothing.
              // AB#PAM-14, criterion 8 (G-GRT-08, AC6): the default shows "Open, Pending, Re-opened" in bold, with the clear icon.
              selected={f.name === 'status' && filters.status === undefined ? [...GRANT_STATUS_DEFAULTS] : filterValues(filters[f.name])}
              options={options[f.name] ?? []}
              labels={f.name === 'status' ? { ...STATUS_LABELS, ...labels[f.name] } : labels[f.name]}
              search={f.search}
            />
          )
        ));
        // AB#PAM-14, U-09.2 G-CON-10 (AC3, AC4): the Contacts By Grant bar is full width with five equal cells per row. Row one is
        // the search, then the boxes, then the icons. With the Assignments panel open, row one is the search, REGION and the
        // icons, and the other boxes follow in pairs. AB#PAM-14, U-09.2 G-CON-12 (AC7): the funnel menu has no Clear Filters or
        // Save Filters As… links on this page.
        if (contactsView) {
          const boxAt = (i: number) => <div key={fields[i].name}>{cells[i]}</div>;
          const icons = (
            <div>
              <FilterIconButtons
                idPrefix="grid"
                exportHref={exportHref}
                exportLabel="Export grants to Excel"
                savedFiltersHref={manageHref}
                refreshHref={refreshHref}
              />
            </div>
          );
          const searchCell = (
            <div>
              <FilterSearchBox id="filter-q" name="q" value={keyword} />
            </div>
          );
          if (panelOpen) {
            const pairRows: number[][] = [];
            for (let i = 1; i < cells.length; i += 2) pairRows.push(i + 1 < cells.length ? [i, i + 1] : [i]);
            return (
              <>
                <div className="pam-filter-grid" style={{ ...CONTACTS_BAR_STYLE, gridTemplateColumns: 'repeat(2, minmax(0, 1fr)) auto' }}>
                  {searchCell}
                  {boxAt(0)}
                  {icons}
                </div>
                {pairRows.map((row, r) => (
                  <div key={r} className="pam-filter-grid" style={{ ...CONTACTS_BAR_STYLE, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                    {row.map(boxAt)}
                  </div>
                ))}
              </>
            );
          }
          const restIdx: number[] = [];
          for (let i = 4; i < cells.length; i++) restIdx.push(i);
          const restRows: number[][] = [];
          for (let i = 0; i < restIdx.length; i += 5) restRows.push(restIdx.slice(i, i + 5));
          return (
            <>
              <div className="pam-filter-grid" style={{ ...CONTACTS_BAR_STYLE, gridTemplateColumns: 'repeat(5, minmax(0, 1fr)) auto' }}>
                {searchCell}
                {[0, 1, 2, 3].map(boxAt)}
                {icons}
              </div>
              {restRows.map((row, r) => (
                <div key={r} className="pam-filter-grid" style={{ ...CONTACTS_BAR_STYLE, gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>
                  {row.map(boxAt)}
                </div>
              ))}
            </>
          );
        }
        const rowOne = cells.slice(0, FILTER_ROW_ONE_BOXES);
        const rest = cells.slice(FILTER_ROW_ONE_BOXES);
        const restRows: (typeof cells)[] = [];
        for (let i = 0; i < rest.length; i += 4) restRows.push(rest.slice(i, i + 4));
        return (
          <>
            <div className="pam-filter-row" style={FILTER_ROW_STYLE}>
              <div style={FILTER_SEARCH_CELL_STYLE}>
                <FilterSearchBox id="filter-q" name="q" value={keyword} />
              </div>
              {rowOne.map((c, i) => (
                <div key={fields[i].name} style={FILTER_ROW_ONE_BOX_STYLE}>{c}</div>
              ))}
              <FilterIconButtons
                idPrefix="grid"
                exportHref={exportHref}
                exportLabel="Export grants to Excel"
                savedFiltersHref={manageHref}
                clearHref={clearHref}
                saveAsHref={saveAsHref}
                refreshHref={refreshHref}
              />
            </div>
            {restRows.map((row, r) => (
              <div key={r} className="pam-filter-grid" style={FILTER_GRID_STYLE}>
                {row}
              </div>
            ))}
          </>
        );
      })()}
    </form>
  );
}

// AB#ST-019, FR-FLT-01 / AB#ST-023, criteria 1-2: the "Save Filters As…" dialog. It posts the grid's filters under a name
// (POST /saved-filters/save); returnTo is the page the dialog was opened on, which the server checks.
export function SaveFilterDialog({ returnTo, notice }: { returnTo: string; notice?: 'saved' | 'saveError' | 'duplicate' }) {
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
