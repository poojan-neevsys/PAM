import { Children } from 'react';
import type { ReactNode } from 'react';
import { SaveFilterDialog } from './contactsByGrant/filterForm';
import { FilterIconButtons, FilterRows, FilterSearchBox } from './gridControls';

// AB#PAM-10, FR-GRID-01, FR-EXP-01, FR-FLT-01 to FR-FLT-04: the one set of grid controls every report uses. Row one holds the
// keyword search, the report's filter boxes (children) and the Export, Saved filters and Refresh icons; below it the saved filters
// are listed, and the Save Filters As… dialog is the same one the Grants grid uses.

// One saved filter of the report, with the link that applies it.
export interface ReportSavedFilterLink {
  id: number;
  name: string;
  href: string;
  isDefault: boolean;
}

// The controls of one report request, built by the route from the request and the user's saved filters.
export interface ReportControls {
  // The keyword in the search box (the "q" parameter).
  keyword: string;
  // The Export icon's link (the same rows as the grid, with the export flag); the icon is left out when not given.
  exportHref?: string;
  // The report's own link without the paging and save controls; the Save Filters As… dialog returns to it.
  returnTo: string;
  // The user's saved filters of this report.
  savedFilters: ReportSavedFilterLink[];
  // The result of the last save ("saved" after a save, or the refused name); undefined when there is none.
  saveState?: 'saved' | 'saveError' | 'duplicate';
  // True when the Save Filters As… dialog is open (?saveFilter=1).
  saveOpen: boolean;
  // The link that opens the Save Filters As… dialog.
  saveAsHref: string;
}

// The controls of a report shown without its request (no keyword, no saved filters, no Export icon).
export const NO_REPORT_CONTROLS: ReportControls = {
  keyword: '',
  returnTo: '',
  savedFilters: [],
  saveOpen: false,
  saveAsHref: '',
};

// AB#PAM-14, G-RPT-10 (AC8, AC9): the sort of a report grid. The sort is carried on the report's own link as "sort" (the column key)
// and "dir" (asc or desc); a header link keeps the filters. Each report names its default column and direction.
export type ReportSortDir = 'asc' | 'desc';
export interface ReportSort {
  key: string;
  dir: ReportSortDir;
}

function reportLinkUrl(base: string): URL {
  return new URL(base || '/', 'http://pam.local');
}

// The sort of a report from its link; a link without a valid sort uses the report's default.
export function reportSortFrom(base: string, defaultKey: string, defaultDir: ReportSortDir): ReportSort {
  const u = reportLinkUrl(base);
  const key = u.searchParams.get('sort');
  const dir = u.searchParams.get('dir');
  return { key: key ?? defaultKey, dir: dir === 'asc' || dir === 'desc' ? dir : defaultDir };
}

// One shared comparer: building one per comparison takes seconds on 40,000 rows.
const SORT_ORDER = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

// Sorts all the rows of a report (before paging) by the value of the chosen column; a column with no value function keeps the order.
// Ties keep the order the rows came in.
export function sortReportRows<T>(rows: readonly T[], sort: ReportSort, values: Record<string, (row: T) => string | number>): T[] {
  const get = values[sort.key];
  if (!get) return [...rows];
  const sign = sort.dir === 'asc' ? 1 : -1;
  return rows
    .map((row, i) => ({ row, i, v: get(row) }))
    .sort((a, b) => {
      const c = typeof a.v === 'number' && typeof b.v === 'number'
        ? a.v - b.v
        : SORT_ORDER.compare(String(a.v), String(b.v));
      return c * sign || a.i - b.i;
    })
    .map((x) => x.row);
}

// A sortable header of a report grid: a link that sorts by the column (the next direction), with the thin arrow on the
// column the grid is sorted by (down for descending, up for ascending).
export function ReportSortTh({ label, sortKey, sort, base }: { label: string; sortKey: string; sort: ReportSort; base: string }) {
  const active = sort.key === sortKey;
  const nextDir: ReportSortDir = active && sort.dir === 'asc' ? 'desc' : 'asc';
  const u = reportLinkUrl(base);
  u.searchParams.set('sort', sortKey);
  u.searchParams.set('dir', nextDir);
  return (
    <th
      scope="col"
      className="sortable"
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
    >
      <a className="sort-button" href={`${u.pathname}${u.search}`}>
        {label}
        {active && <span className="sort-arrow" aria-hidden="true">{sort.dir === 'asc' ? '↑' : '↓'}</span>}
      </a>
    </th>
  );
}

// The filter rows: the search box, the filter boxes, then the icon buttons at the end of row one (as on the Grants grid).
export function ReportFilterForm({
  gridKey, gridName, path, hidden = {}, clearHref, controls = NO_REPORT_CONTROLS, rows, boxes = {}, columns = 6, children,
}: {
  // The grid's key (its element ids are built from it, for example "sf425-alerts-q").
  gridKey: string;
  // The grid's name (the Export icon's label).
  gridName: string;
  // The page's path; the filter form submits to it.
  path: string;
  // Hidden fields the page keeps when the form is submitted (for example the tab).
  hidden?: Record<string, string>;
  clearHref: string;
  controls?: ReportControls;
  // AB#PAM-14, AC1 (U-03): the filter rows. Each row lists its filter keys in order; row one starts with the keyword search.
  // A key names a box in `boxes`. Every row but the last is full. Without rows, the children fill rows of `columns` cells.
  rows?: string[][];
  boxes?: Record<string, ReactNode>;
  columns?: number;
  // The report's filter boxes (none for a report with no filter boxes).
  children?: ReactNode;
}) {
  const cells: ReactNode[] = [
    <FilterSearchBox id={`${gridKey}-q`} name="q" value={controls.keyword} />,
    ...(rows ? rows.flat().map((k) => boxes[k] ?? null) : Children.toArray(children)),
  ];
  const rowLength = rows ? Math.max((rows[0]?.length ?? 0) + 1, ...rows.map((keys) => keys.length)) : columns;
  // A report drawn without its request (controls not given) shows the search, filter boxes and Clear, with no saved filters.
  return (
    <>
      {/* AB#PAM-14, G-RPT-02 / G-RPT-02 (AC5): no line of saved filters above the form; they are listed in the funnel menu. */}
      {controls.saveState === 'saved' && <p role="status">Filter saved.</p>}
      <form method="get" action={path} aria-label="Filters">
        {Object.entries(hidden).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        {/* AB#PAM-10, FR-EXP-01 and FR-FLT-04: Export (the rows that match), Saved filters (Manage My Filters). */}
        {/* AB#PAM-12, criterion 2: Refresh reloads the report's own link (its filters, without paging or save controls). */}
        {/* AB#PAM-14, G-RPT-02 (AC3-AC5): the funnel menu holds the saved filters, Clear Filters and Save Filters As…. */}
        <FilterRows
          columns={rowLength}
          cells={cells}
          icons={(
            <FilterIconButtons
              idPrefix={gridKey}
              exportHref={controls.exportHref}
              exportLabel={`Export ${gridName} to Excel`}
              savedFiltersHref={`/saved-filters?grid=${encodeURIComponent(gridKey)}`}
              savedFilterItems={controls.savedFilters}
              clearHref={clearHref}
              saveAsHref={controls.saveAsHref || undefined}
              refreshHref={controls.returnTo || path}
            />
          )}
        />
      </form>
      {controls.saveOpen && (
        <SaveFilterDialog
          returnTo={controls.returnTo}
          notice={controls.saveState === 'saveError' || controls.saveState === 'duplicate' ? controls.saveState : undefined}
        />
      )}
    </>
  );
}
