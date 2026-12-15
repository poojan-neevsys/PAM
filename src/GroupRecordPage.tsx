import type { Assignment, GrantFilters, GrantRow } from './contactStore';
import { AssignmentsPanel, GridColumnsPicker, GrantFilterForm, GrantsGrid, queryFor } from './ContactsByGrant';
import { EMPTY_VALUE } from './emptyValue';
import { Pager, pageParams } from './Pager';
import type { GridPaging } from './Pager';
import { AlertBadges } from './PaymentRequestsQueue';

export interface GroupRecordPageProps {
  // Record type shown in the heading, e.g. "Grant Program".
  kindLabel: string;
  // The clicked value (the record's name).
  name: string;
  // Path of the record page (e.g. "/grant-programs"); its filter form and grid links use it.
  pagePath: string;
  // Distinct values of the related grants (all of them, not only the filtered ones); empty when none.
  summaryPortfolios: string[];
  programOffices: string[];
  gsModules: string[];
  // Related grants after the filters, in the same columns as the Grants grid.
  grants: GrantRow[];
  // The Grants view filters (FR-GRID) and the grant selected in the grid, with its assignments.
  filters: GrantFilters;
  selected?: GrantRow;
  assignments: Assignment[];
  // AB#ST-007, criterion 2: the selected grant record's last change time (ISO); empty when not recorded.
  selectedUpdatedAt: string;
  // AB#ST-011: the Related Grants keyword search (already applied to `grants`); empty when none.
  keyword?: string;
  // AB#ST-012, FR-GRID-02: the choices of each Related Grants filter (by filter name).
  filterOptions?: Record<string, string[]>;
  // AB#ST-013, FR-GRID-03: the page of `grants` shown, with its paging controls. Without it every related grant is shown.
  paging?: GridPaging;
  // AB#ST-015, FR-GRID-05: the optional columns shown (the defaults when not given) and the Portfolio of each grant, by grant id.
  columns?: string[];
  portfolios?: Record<number, string>;
  // AB#ST-030, criterion 1: the assignments of each grant (by grant id), for the email and phone of each role cell's names.
  assignmentsByGrant?: Map<number, Assignment[]>;
  // AB#ST-004, criterion 1 (BR-ALR-02): the active alerts of each related grant, by grant id (grid badges).
  alertsByGrant?: Map<number, string[]>;
  // AB#ST-015, FR-GRID-05: the open column checklist (its checked keys) and whether a refused save is shown.
  columnPicker?: { checked: string[]; error: boolean };
}

// Distinct, non-empty values in their first-seen order, joined for a summary cell; an en dash when there are none.
const summaryValue = (values: string[]): string => {
  const distinct = [...new Set(values.map((v) => v.trim()).filter((v) => v !== ''))];
  return distinct.length === 0 ? EMPTY_VALUE : distinct.join(', ');
};

// AB#ST-010, criterion 1 (FR-GEN-09): record page for a Grant Program, Program Office or Portfolio.
// The Summary card shows the name and the values PAM holds; acronym, type/sub-type and CFDA numbers are not
// recorded in PAM, so they show an en dash ("as available").
// AB#ST-010, criterion 2: the Related Grants grid is the Grants grid with the same Filters form and selected-row
// Assignments panel as the By Grant view (FR-GRID): the same columns, cells and row behavior; a FAIN opens Grant Detail.
export function GroupRecordPage({
  kindLabel,
  name,
  pagePath,
  summaryPortfolios,
  programOffices,
  gsModules,
  grants,
  filters,
  selected,
  assignments,
  selectedUpdatedAt,
  keyword = '',
  filterOptions = {},
  paging,
  columns,
  portfolios,
  columnPicker,
  assignmentsByGrant,
  alertsByGrant,
}: GroupRecordPageProps) {
  // The record's value travels with every link and with the filter form, so the page keeps its record.
  const base = { value: name };
  // AB#ST-013, FR-GRID-03: one page of the related grants (all of them without paging); row links keep the page.
  const shown = paging ? grants.slice(paging.win.start, paging.win.end) : grants;
  const rowBase = { ...base, ...pageParams(paging) };
  // AB#ST-015, FR-GRID-05: the grid's current query (value, filters, page, keyword and selected grant) for the column picker.
  const pickerQuery = queryFor(filters, selected?.id, rowBase, keyword);
  // AB#ST-016, criterion 1: the Refresh link (in the Filters form) reloads this record's grid with the applied filters kept.
  return (
    <main>
      <h1>{name}</h1>
      <p>{kindLabel}</p>
      <section aria-labelledby="summary-title">
        <h2 id="summary-title">Summary</h2>
        <dl>
          <dt>Name</dt>
          <dd>{name}</dd>
          <dt>Acronym</dt>
          <dd>{EMPTY_VALUE}</dd>
          <dt>Type / Sub-type</dt>
          <dd>{EMPTY_VALUE}</dd>
          <dt>Portfolio</dt>
          <dd>{summaryValue(summaryPortfolios)}</dd>
          <dt>Program Office</dt>
          <dd>{summaryValue(programOffices)}</dd>
          <dt>GrantSolutions Module</dt>
          <dd>{summaryValue(gsModules)}</dd>
          <dt>CFDA Numbers</dt>
          <dd>{EMPTY_VALUE}</dd>
        </dl>
      </section>
      <section aria-labelledby="related-grants-title">
        <h2 id="related-grants-title">Related Grants</h2>
        <GrantFilterForm
          filters={filters}
          action={pagePath}
          hiddenFields={base}
          keyword={keyword}
          options={filterOptions}
          clearHref={`${pagePath}${queryFor({}, undefined, base)}`}
          refreshHref={`${pagePath}${queryFor(filters, selected?.id, rowBase, keyword)}`}
        />
        <GrantsGrid
          caption={`Grants related to ${name}`}
          grants={shown}
          selectedId={selected?.id}
          rowHref={(id) => `${pagePath}${queryFor(filters, id, rowBase, keyword)}`}
          columns={columns}
          portfolios={portfolios}
          assignmentsByGrant={assignmentsByGrant}
          alertsByGrant={alertsByGrant}
          renderAlerts={(alerts) => <AlertBadges alerts={alerts} />}
        />
        {/* AB#ST-013, FR-GRID-03: paging controls and the count of the related grants. */}
        {paging && <Pager idPrefix="related" label="Related grants pages" total={grants.length} {...paging} />}
        {/* AB#ST-015, FR-GRID-05: Show/Select Grid Columns under the related grants grid (its own saved choice). */}
        <GridColumnsPicker
          path={pagePath}
          query={pickerQuery}
          checked={columnPicker?.checked}
          error={columnPicker?.error}
        />
        {/* AB#ST-025, criteria 1-4 (FR-EXP-01, FR-GEN-09): the Export icon downloads the related grants that match the filters. */}
        <p>
          <a
            id="grid-export"
            href={`/grants/export${queryFor(filters, undefined, { ...base, record: pagePath.slice(1) }, keyword)}`}
            aria-label="Export related grants to Excel"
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
            closeHref={`${pagePath}${queryFor(filters, undefined, rowBase, keyword)}`}
          />
        )}
      </section>
    </main>
  );
}
