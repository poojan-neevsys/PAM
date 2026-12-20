import type { ReactNode } from 'react';
import { SaveFilterDialog } from './contactsByGrant/filterForm';
import { FilterIconButtons, FilterSearchBox } from './gridControls';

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

// The filter row: the search box, the filter boxes, then the icon buttons at the end (as on the Grants grid).
// AB#PAM-12, criterion 1 and 2 (U-01b, AC1, AC2): shared by every report, so the Closeout card draws the same row. A row is a grid of
// six equal-width columns (the search box and up to five filter boxes), so every box on every row has the same width and the rows
// fill the card. The seventh column holds the icon buttons, at the end of the first row (the icons set their own column, see gridControls).
export const FILTER_ROW_STYLE = {
  display: 'grid',
  gridTemplateColumns: 'repeat(6, minmax(0, 1fr)) minmax(128px, max-content)',
  alignItems: 'center',
  gap: 6,
  marginBottom: 6,
} as const;

export function ReportFilterForm({
  gridKey, gridName, path, hidden = {}, clearHref, controls = NO_REPORT_CONTROLS, children,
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
  // The report's filter boxes (none for a report with no filter boxes).
  children?: ReactNode;
}) {
  // A report drawn without its request (controls not given) shows the search, filter boxes and Clear, with no saved filters.
  return (
    <>
      {/* AB#PAM-10, FR-FLT-02: the saved filters of this report; each link applies its filter. */}
      {controls.savedFilters.length > 0 && (
        <p id={`${gridKey}-saved-filters`} role="group" aria-label="Saved filters">
          <span>Filters</span>{' '}
          {controls.savedFilters.map((f) => (
            <a key={f.id} href={f.href} className="saved-filter">
              {f.name}
              {f.isDefault ? ' (default)' : ''}
            </a>
          ))}
        </p>
      )}
      {controls.saveState === 'saved' && <p role="status">Filter saved.</p>}
      <form method="get" action={path} aria-label="Filters">
        {Object.entries(hidden).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <div className="pam-filter-row" style={FILTER_ROW_STYLE}>
          {/* AB#PAM-10, FR-GRID-01: the keyword search (name "q"). */}
          <FilterSearchBox id={`${gridKey}-q`} name="q" value={controls.keyword} />
          {children}
          {/* AB#PAM-10, FR-EXP-01 and FR-FLT-04: Export (the rows that match), Saved filters (Manage My Filters). */}
          {/* AB#PAM-12, criterion 2: Refresh reloads the report's own link (its filters, without paging or save controls). */}
          <FilterIconButtons
            idPrefix={gridKey}
            exportHref={controls.exportHref}
            exportLabel={`Export ${gridName} to Excel`}
            savedFiltersHref={`/saved-filters?grid=${encodeURIComponent(gridKey)}`}
            refreshHref={controls.returnTo || path}
          />
        </div>
        {/* AB#PAM-12, criterion 3: the button reads "Apply Filters" and never wraps or is cut off; "Clear Filters" is a link next to it. */}
        <button type="submit" style={{ whiteSpace: 'nowrap', flex: 'none' }}>Apply Filters</button>{' '}
        <a id={`${gridKey}-clear`} href={clearHref} style={{ whiteSpace: 'nowrap' }}>Clear Filters</a>{' '}
        {/* AB#PAM-10, FR-FLT-01: the Save Filters As… dialog opens with ?saveFilter=1. */}
        <a id={`${gridKey}-save-as`} href={controls.saveAsHref}>Save Filters As…</a>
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
