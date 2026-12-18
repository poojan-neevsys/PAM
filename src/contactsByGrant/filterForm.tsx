import { GRANT_STATUS_DEFAULTS, filterValues } from '../contactStore';
import type { GrantFilters } from '../contactStore';
import { FilterIconButtons, FilterSearchBox } from '../gridControls';
import { FILTER_FIELDS, PROJECT_END_FIELD, SavedFilter, savedFilterApplied, savedFilterToggled } from './filters';
import type { FilterField } from './filters';
import { MultiFilterSelect } from './grid';

// AB#PAM-11, criterion 7 (AC7): the Project End Date range (two date inputs, each with its own label).
function ProjectEndRange({ from, to }: { from: string; to: string }) {
  return (
    <fieldset className="pam-filter-range" style={{ display: 'flex', alignItems: 'center', gap: 6, border: '1px solid #D4D4D4', padding: '2px 6px', margin: 0 }}>
      <legend style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', color: '#222222' }}>Project End Date</legend>
      <label htmlFor="filter-projectEndFrom" style={{ fontSize: 11 }}>From</label>
      <input id="filter-projectEndFrom" type="date" name="projectEndFrom" defaultValue={from} />
      <label htmlFor="filter-projectEndTo" style={{ fontSize: 11 }}>To</label>
      <input id="filter-projectEndTo" type="date" name="projectEndTo" defaultValue={to} />
    </fieldset>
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
  labels = {},
  fields = FILTER_FIELDS,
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
        {fields.map((f) =>
          f.name === PROJECT_END_FIELD ? (
            // AB#PAM-11, criterion 7 (AC7): Project End Date is a date range, not a list of values.
            <ProjectEndRange key={f.name} from={filters.projectEndFrom ?? ''} to={filters.projectEndTo ?? ''} />
          ) : (
            <MultiFilterSelect
              key={f.name}
              name={f.name}
              label={f.label}
              // AB#ST-018, AC1 (07-grants.md): with no Status chosen (status not in the query) the grid applies the default
              // statuses, so the STATUS control shows them too. An explicitly empty Status (an empty list) shows nothing.
              selected={f.name === 'status' && filters.status === undefined ? [...GRANT_STATUS_DEFAULTS] : filterValues(filters[f.name])}
              options={options[f.name] ?? []}
              labels={labels[f.name]}
              search={f.search}
            />
          )
        )}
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
