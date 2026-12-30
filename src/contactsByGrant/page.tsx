import type { ReactNode } from 'react';
import { GRANT_ROLES } from '../contactStore';
import type { Assignment } from '../contactStore';
import { isContactEditEnabled } from '../featureFlags';
import { grantDetailHref } from '../RecordLinks';
import { formatStoredDate } from '../dataFreshness';
import { orEmptyDash } from '../emptyValue';
import { portfolioLabel, programOfficeLabel } from '../gridControls';
import { Pager, pageParams } from '../Pager';
import { GrantContactsSection, grantSummaryOf } from './contactsSection';
import { GrantFilterForm, SaveFilterDialog } from './filterForm';
import { CONTACTS_BY_GRANT_FILTER_FIELDS, CONTACTS_BY_GRANT_PATH, FILTER_FIELDS, queryFor, savedFilterQuery } from './filters';
import { GrantsGrid } from './grid';
import { AssignmentsPanel, ContactsViewTabs, DETAIL_ACTIONS_STYLE, DETAIL_HEADER_STYLE, GrantActionLinks } from './panels';
import { FfrReportsSection, NccSection, PamNotesSection, PostAwardAmendmentsSection } from './sections';
import { ContactsByGrantProps, GRANT_DETAIL_TABS, RAIL_LAYOUT_STYLE, RAIL_MAIN_STYLE } from './types';

// "CH - HEAD START PROJECTS" as its code, "CH" (a name without a code is kept).
const codeOf = (label: string): string => orEmptyDash(label.split(' - ')[0]);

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
  labels = {},
  paging,
  columns,
  portfolios = {},
  savedFilters = [],
  assignmentsByGrant = new Map<number, Assignment[]>(),
  detail = false,
  filterNotice,
  saveOpen = false,
  contactError,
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
  financials,
  history,
  grantContacts,
  notes = [],
  notesTotal,
  notesPaging,
  notesShowRecipient = false,
  recipientNotes = [],
  renderers = {},
  contactsView = false,
  assignmentKeyword = '',
}: ContactsByGrantProps) {
  const pagingBase = pageParams(paging);
  // The grid's own page: /contacts-by-grant for the Contacts view, /grants for the Grants page.
  const gridPath = contactsView ? CONTACTS_BY_GRANT_PATH : '/grants';
  // Grant Detail keeps its grant in the path; the By Grant view keeps the selected grant in the grant parameter.
  const basePath = detail && selected ? `/grants/${selected.id}` : gridPath;
  const gridGrantId = detail ? undefined : selected?.id;
  const tabBase: Record<string, string> = detail ? { tab } : {};
  // AB#ST-009, criterion 4: the obligation bucket of the grid is kept by every link and form of the By Grant view.
  const obligationBase: Record<string, string> = !detail && obligation ? { obligation } : {};
  const hiddenFields: Record<string, string> = detail
    ? { tab }
    : {
      ...obligationBase,
      ...(filters.sort ? { sort: filters.sort, dir: filters.sortDir ?? 'asc' } : {}),
      ...(selected ? { grant: String(selected.id) } : {}),
    };
  const shown = paging ? grants.slice(paging.win.start, paging.win.end) : grants;
  const rowHref = (id: number): string => (detail ? grantDetailHref(id) : `${gridPath}${queryFor(filters, id, { ...pagingBase, ...obligationBase }, keyword)}`);
  const saveBack = `${basePath}${queryFor(filters, gridGrantId, { ...tabBase, ...pagingBase }, keyword)}`;
  const saveAsHref = `${basePath}${queryFor(filters, gridGrantId, { ...tabBase, ...pagingBase, saveFilter: '1' }, keyword)}`;
  // AB#R-56, criterion 1: the History tab shows no payment alert cards (only the title, buttons, tabs and the History card).
  // AB#R-57, criterion 1: the Contacts tab shows none either.
  const paymentAlertsNode = detail && selected && tab !== 'history' && tab !== 'contacts' && paymentRequestAlerts.length > 0 && renderers.paymentAlerts
    ? renderers.paymentAlerts(paymentRequestAlerts)
    : null;
  return (
    <main>
      {paymentAlertsNode}
      {/* AB#PAM-10, criterion 1 (FR-GDP-02): Grant Detail title "FAIN: {FAIN} | Grant Program: {code} | Program Office: {code}" (G-GDP-01). */}
      {/* AB#PAM-10, round 2: on Grant Detail the page header holds the title (left) and Send Email / Edit Grantor Assignment (top right). */}
      {/* AB#PAM-14, U-15.1 G-GDP-01 (AC1): the Grant Detail title is about 24px, normal weight (.grant-detail-title). */}
      {detail && selected ? (
        <div style={DETAIL_HEADER_STYLE}>
          <h1 className="grant-detail-title" style={{ margin: 0 }}>{`FAIN: ${selected.fain} | Grant Program: ${codeOf(selected.grantProgram)} | Program Office: ${codeOf(programOfficeLabel(selected.programOffice))}`}</h1>
          <div style={DETAIL_ACTIONS_STYLE}>
            <GrantActionLinks grant={selected} />
          </div>
        </div>
      ) : contactsView ? (
        // AB#PAM-10, criterion 8: the page title on the left, the action buttons at the top right.
        <div style={DETAIL_HEADER_STYLE}>
          <h1 style={{ margin: 0 }}>Contacts</h1>
          <div style={DETAIL_ACTIONS_STYLE}>
            {/* AB#PAM-14, U-01 G-CON-06 (AC10): the outlined button with the tooltip; shown only when the contact-edit switch is on. */}
            {isContactEditEnabled() && (
              <a href="/recipient-contacts/new" className="btn-outline" title="Add Recipient Contact">
                ADD RECIPIENT CONTACT
              </a>
            )}
          </div>
        </div>
      ) : (
        <h1>Grants</h1>
      )}
      {/* AB#ST-021, criterion 1 (FR-UI-08): on the Contacts By Grant page the BY GRANT, BY RECIPIENT and BY CONTACT tabs replace
          the sidebar links. The Grants page and Grant Detail (detail) have no tabs. */}
      {!detail && contactsView && (
        <ContactsViewTabs current="grant" />
      )}
      {/* AB#PAM-14, U-09.1 G-CON-07 (AC6): a refused POST /contacts shows its message here, not on a separate page. */}
      {!detail && contactsView && contactError && <p role="alert">{contactError}</p>}
      {/* AB#ST-017, criterion 1 (FR-UI-06): order of the Grants page is the five metric tiles, the Grant Obligation Period Breakdown
          card, then the All Grants card. */}
      {/* AB#PAM-10, round 4 (criterion 2): the Contacts By Grant grid is its own page, so the Grants dashboard sections stay off it. */}
      {!detail && !contactsView && metricTiles !== undefined && renderers.metricTiles ? (
        <>
          {/* AB#PAM-14, U-08.1 G-GRT-02 (info-circle icon): the info line under the title, drawn with the Home info-line style. */}
          <p className="home-info">
            <svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M12 11v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <circle cx="12" cy="7.5" r="1.3" fill="currentColor" />
            </svg>
            <span>The metrics below are based on active grants. Hover over the data visualizations to view tooltips containing labels and their associated values.</span>
          </p>
          {renderers.metricTiles(metricTiles)}
        </>
      ) : null}
      {/* AB#ST-009, criteria 1-4 (FR-GRT-02): the stacked bar of active grants by obligation period; a segment filters the grid. */}
      {!detail && !contactsView && obligationCounts !== undefined && renderers.obligationChart
        ? renderers.obligationChart({
            counts: obligationCounts,
            selected: obligation,
            hrefFor: (key) => `${gridPath}${queryFor(filters, undefined, key ? { obligation: key } : {}, keyword)}`,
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
              labels={labels}
              // AB#PAM-11, criterion 6 (AC6): the Contacts By Grant page has its own filters, in its order.
              fields={contactsView ? CONTACTS_BY_GRANT_FILTER_FIELDS : FILTER_FIELDS}
              // AB#PAM-14, U-09.2 G-CON-10: the Contacts By Grant bar has its own layout; it changes when the panel is open.
              contactsView={contactsView}
              panelOpen={selected !== undefined}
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
            {/* AB#R-74, criterion 2: the Grants page has no assignment edit action, so its grid has no selection checkboxes. */}
            <GrantsGrid
              caption="Grants"
              grants={shown}
              selectedId={selected?.id}
              rowHref={rowHref}
              // AB#PAM-14, G-CON-14 / G-CON-15: Contacts By Grant shows exactly FAIN and the six roles, with no checkbox column.
              // AB#R-74, criterion 2: no assignment edit from the Grants page, so no checkbox column there either.
              columns={contactsView ? [...GRANT_ROLES] : columns}
              selectable={false}
              portfolios={portfolios}
              assignmentsByGrant={assignmentsByGrant}
              alertsByGrant={alertsByGrant}
              renderAlerts={renderers.alerts}
              // AB#PAM-12, AC4 (07-grants.md): on the Grants page only FAIN and the recipient name are links.
              plainCells={!contactsView}
              sort={filters.sort ? { key: filters.sort, dir: filters.sortDir ?? 'asc' } : undefined}
              // A header click keeps the search, filters and rows per page; the page is left out, so it goes back to page 1.
              sortBase={`${gridPath}${queryFor(filters, gridGrantId, { ...(paging ? { size: String(paging.pageSize) } : {}), ...obligationBase }, keyword)}`}
            />
            {/* AB#ST-013, FR-GRID-03: paging controls and the count of the grants. */}
            {paging && <Pager idPrefix="grants" label="Grants pages" total={grants.length} {...paging} />}
          </>
        );
        // AB#ST-017, criterion 1: on the Grants page the list is the "All Grants" card (not on Grant Detail).
        // AB#PAM-10, criterion 2: the Contacts By Grant page draws the grid without the "All Grants" card.
        // AB#PAM-14, U-09.1 G-CON-02 (AC2, AC4): the Contacts By Grant list is a white card titled "Contacts List By Grants".
        const contactsCard = (body: ReactNode) => (
          <section aria-labelledby="contacts-by-grant-title" id="contacts-by-grant" className="card">
            <h2 id="contacts-by-grant-title">Contacts List By Grants</h2>
            {body}
          </section>
        );
        const allGrantsCard = (body: ReactNode) => detail ? body : contactsView ? contactsCard(body) : (
          // AB#PAM-14, U-08.1 G-GRT-01 (AC2): the All Grants list is its own white card on the grey page.
          <section aria-labelledby="all-grants-title" id="all-grants" className="card">
            <h2 id="all-grants-title">All Grants</h2>
            {body}
          </section>
        );
        // AB#PAM-10, round 2 (story: Grant Detail is its own record page): Grant Detail draws no grants list, filters or grid.
        if (detail) return null;
        if (!selected) return allGrantsCard(listBlock);
        return (
          <div className="side-split">
            <div className="side-split-main">{allGrantsCard(listBlock)}</div>
            <AssignmentsPanel
              selected={selected}
              assignments={assignments}
              closeHref={`${gridPath}${queryFor(filters, undefined, { ...pagingBase, ...obligationBase }, keyword)}`}
              panelHref={`${gridPath}${queryFor(filters, selected.id, { ...pagingBase, ...obligationBase }, keyword)}`}
              keyword={assignmentKeyword}
            />
          </div>
        );
      })()}
      {detail && selected && (
        <section aria-label="Grant Detail" id="grant-detail">
          {/* AB#ST-013, criterion 1 (FR-GDP-02): the Grant Detail tabs. */}
          {/* AB#PAM-14, U-01 G-GDP-04 (AC5, AC6): record tabs, styled by .record-tabs. */}
          <nav className="record-tabs" aria-label="Grant Detail tabs">
            <ul>
              {GRANT_DETAIL_TABS.map((t) => (
                <li key={t.key}>
                  <a href={`/grants/${selected.id}?tab=${t.key}`} aria-current={tab === t.key ? 'page' : undefined}>{t.label}</a>
                </li>
              ))}
            </ul>
          </nav>
          {/* AB#ST-007, criterion 2 (decision: Last Updated is kept): the Last Updated date of the grant record, under the tabs. */}
          {/* AB#R-56, criterion 1: the History tab shows no Last Updated, Grant Summary or right-hand cards. */}
          {/* AB#R-57, criterion 1: the Contacts tab shows no Last Updated, Grant Summary or right-hand cards either. */}
          {tab !== 'history' && tab !== 'contacts' && <p>Last Updated: {formatStoredDate(selectedUpdatedAt) || 'Not available'}</p>}
          {tab === 'history' ? (
            // AB#R-56, criterion 1: the History tab is one full-width card under the tabs.
            history !== undefined && renderers.history ? renderers.history(history) : null
          ) : tab === 'contacts' ? (
            // AB#R-57, criteria 1-4: the Contacts tab is full width: the three cards, then All Contacts (collapsed).
            <GrantContactsSection assignments={assignments} view={grantContacts} pagePath={`/grants/${selected.id}`} />
          ) : (
          <div style={RAIL_LAYOUT_STYLE}>
            <div style={RAIL_MAIN_STYLE}>
              {/* AB#PAM-14, U-15.2 G-GDP-07 (AC1): the Grant Summary card is the first card of the main column. */}
              {renderers.summary
                ? renderers.summary(grantSummaryOf(selected, financials, {
                    portfolio: portfolioLabel(portfolios[selected.id] ?? ''),
                    usaspendingUrl: rail?.usaspendingUrl ?? '',
                  }))
                : null}
              {tab === 'info' && (
                <>
                  {/* AB#PAM-10, criterion 1 (FR-GDP-02): PAM Notes, a collapsible card of the grant's notes (grant_note). */}
                  <PamNotesSection
                    grantId={selected.id}
                    notes={notes}
                    total={notesTotal}
                    paging={notesPaging}
                    showRecipient={notesShowRecipient}
                    recipientNotes={recipientNotes}
                  />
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
                        stored: financials,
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
            </div>
            {/* AB#ST-016, criteria 1-3 (FR-GDP-05): the right rail (alerts, grantor primary assignments, recipient, UEI, activity). */}
            {rail !== undefined && renderers.rail ? renderers.rail(rail, assignments) : null}
          </div>
          )}
        </section>
      )}
    </main>
  );
}
