import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CONTACTS_BY_GRANT_PATH, ContactsByGrant, gridCellText, matchesGrantKeyword, parseGrantDetailTab, queryFor } from '../ContactsByGrant';
import { GRANT_ALERT_TILES, grantMetricTiles } from '../grantMetricTiles';
import { countObligationBuckets, obligationBucket, parseObligationKey } from '../grantObligationPeriod';
import { GRANT_GRID_ID, GRANT_GRID_OPTIONAL_COLUMNS, GRID_PAGE_PATHS, gridIdForPath, parseGridColumnKeys } from '../gridColumns';
import { dateOrText, readExportMaxRows } from '../xlsxExport';
import type { XlsxCell } from '../xlsxExport';
import { recordUserActivity } from '../userActivity';
import { matchesAssignmentKeyword } from '../ContactsByRecipient';
import type { ContactStore, GrantRow, GroupRecordKind } from '../contactStore';
import { PAM_NOTE_TAG_MAX, PAM_NOTE_TEXT_MAX } from '../AddPamNoteDialog';
import { AddGrantNotesDialog } from '../contactsByGrant/sections';
import { GroupRecordPage } from '../GroupRecordPage';
import { grantHistoryView } from '../GrantHistory';
import { paaRowsFor } from '../postAwardAmendments';
import { nccRowsFor } from '../ncc';
import { financialSummaryRows, parseFinancialFilter } from '../financialSummary';
import { grantProgramHref, portfolioHref, programOfficeHref } from '../RecordLinks';
import { REPORT_GRIDS } from '../reportGrid';
import { isAssignmentEditEnabled, isUpstreamWritebackEnabled } from '../featureFlags';
import { writebackWithRetry } from '../upstreamWriteback';
import { BulkEditGrantorAssignment, CLEAR_GRANT_SELECTION_SCRIPT, GRANT_SELECTION_SCRIPT, REASSIGNABLE_GS_MODULE } from '../EditGrantorAssignment';
import type { BulkGrantorAssignmentValues } from '../EditGrantorAssignment';
import { htmlPage } from '../layout';
import { Pager, defaultPageSize, gridPaging } from '../Pager';
import { currentUser, isSameSiteRequest } from './access';
import { NEXT, RouteContext, exportTooLargePage, readBody, sendWorkbook } from './context';
import { FINANCIAL_SUMMARY_GRID_ID, GRANT_VIEW_RENDERERS, RECORD_KINDS, assignmentsOfGrants, defaultSavedFilterLocation, grantAlertsByGrant, grantContactsViewFor, grantFilterOptions, grantFiltersFrom, grantRailData, gridColumnProps, paymentRequestAlertCardsFor, savedFiltersFor, savedFinancialFilterFor, grantFilterChoices } from './grantHelpers';

// AB#PAM-11, criteria 1-3 (N-03): the grant ids of a selection (from the query string or the form): whole numbers above zero,
// each once, in the order given. Anything else is ignored.
function selectedGrantIds(values: string[]): number[] {
  const ids = new Set<number>();
  for (const part of values.join(',').split(',')) {
    const n = Number(part.trim());
    if (Number.isInteger(n) && n > 0) ids.add(n);
  }
  return [...ids];
}

// AB#PAM-24, R-83 criterion 4: the Grants page link the pop-up returns to (search, filters and page kept). Only the Grants pages
// are accepted; anything else goes to the Grants page.
function grantsReturnTo(raw: string | null): string {
  const fallback = '/grants';
  if (!raw) return fallback;
  try {
    const u = new URL(raw.slice(0, 2000), 'http://localhost');
    if (u.pathname !== '/grants' && u.pathname !== CONTACTS_BY_GRANT_PATH) return fallback;
    return `${u.pathname}${u.search}`;
  } catch {
    return fallback;
  }
}

// AB#PAM-24, R-83 criteria 2 and 4: the Add PAM Note to Selected Grants pop-up as a full page, listing the grants still chosen.
function notesDialogPage(store: ContactStore, ids: number[], note: string, tag: string, returnTo: string, error?: string): string {
  const grants = ids.flatMap((id) => {
    const g = store.getGrant(id);
    return g ? [{ id, fain: String(g.fain) }] : [];
  });
  return htmlPage(
    'Add PAM Note to Selected Grants',
    renderToStaticMarkup(createElement(AddGrantNotesDialog, { grants, note, tag, returnTo, error })),
    returnTo.split('?')[0]
  );
}

// AB#R-74, criterion 5: the link the editor returns to (Cancel, Save). Only the Assignment report's own link is accepted, so the
// value cannot send the user to another site. Returns the path and query, or undefined.
function reportReturnTo(raw: string | null): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw.slice(0, 2000), 'http://localhost');
    if (u.pathname !== REPORT_GRIDS.assignment.path) return undefined;
    return `${u.pathname}${u.search}`;
  } catch {
    return undefined;
  }
}

export async function grantRoutes({ req, res, url, send, store, upstream }: RouteContext): Promise<unknown> {
  // ST-002: read-only By Grant view and Assignments panel.
  // AB#PAM-10, criteria 1-2: /contacts-by-grant is the Contacts By Grant grid (the same grid, with the Contacts tabs).
  if (req.method === 'GET' && (url.pathname === '/grants' || url.pathname === CONTACTS_BY_GRANT_PATH)) {
    // AB#ST-021, criterion 1: a fresh open applies the default saved filter (the Grants page).
    const defaulted = url.pathname === '/grants' ? defaultSavedFilterLocation(store, req, url) : undefined;
    if (defaulted !== undefined) return send(303, '', { Location: defaulted });
    // AB#ST-012, FR-GRID-02: multi-select filters (see grantFiltersFrom).
    const { filters, keyword } = grantFiltersFrom(url.searchParams);
    // AB#ST-019, FR-FLT-01 / AC4-AC6: the "Save Filters As…" dialog and its result (saved, or refused with its message).
    const saveError = url.searchParams.get('saveError');
    const filterNotice: 'saved' | 'saveError' | 'duplicate' | undefined =
      saveError === 'duplicate' ? 'duplicate' : saveError === '1' ? 'saveError' : undefined;
    // AB#ST-011, criteria 1-2 (FR-GRID-01): the keyword search narrows the grid's grants.
    const gid = Number(url.searchParams.get('grant'));
    const selected = Number.isInteger(gid) && gid > 0 ? store.getGrant(gid) : undefined;
    // AB#ST-009, criteria 1-4 (FR-GRT-02): the chart counts the not-closed grants; ?obligation= filters the grid to one bucket.
    const now = new Date();
    const bucketOf = (g: GrantRow) => obligationBucket(g.currentBudgetStart, g.currentBudgetEnd, now);
    const obligation = parseObligationKey(url.searchParams.get('obligation'));
    // AB#PAM-10, round 4 (criterion 2): the Contacts By Grant page is its own grid, so it reads no Grants dashboard counts.
    const contactsOnly = url.pathname === CONTACTS_BY_GRANT_PATH;
    const openGrants = contactsOnly ? undefined : store.listGrants({});
    const obligationCounts = openGrants && countObligationBuckets(openGrants.map(bucketOf));
    const grantRows = store
      .listGrants(filters, openGrants)
      .filter((g) => matchesGrantKeyword(g, keyword) && (obligation === undefined || bucketOf(g) === obligation));
    // AB#PAM-11, criteria 1-6 (N-02, AC2-AC6): the filter choices (reference lists and grantor staff), shown even with no grants.
    const grantChoices = grantFilterChoices(store, filters);
    // AB#ST-013, FR-GRID-03: the grants grid pages 20 rows at a time by default.
    const paging = gridPaging(url.searchParams, url.pathname, grantRows.length, defaultPageSize('other'));
    // AB#PAM-10, round 4 (performance): the role cells of the rows shown read their grants' assignments only.
    const shownIds = grantRows.slice(paging.win.start, paging.win.end).map((g) => g.id);
    const assignmentsOfShown = assignmentsOfGrants(store, shownIds);
    const page = renderToStaticMarkup(
      createElement(ContactsByGrant, {
        grants: grantRows,
        paging,
        filters,
        keyword,
        // AB#PAM-11, criteria 1-3 (N-02): the choices come from the reference lists; Program Office and Grant Program follow Region.
        options: grantChoices.options,
        // AB#PAM-11, criterion 6 (AC6): the people filters show "Name (email)".
        labels: grantChoices.labels,
        selected,
        assignments: selected ? store.listAssignments(selected.id) : [],
        // AB#ST-009, criteria 1-4: the obligation period chart and the bucket the grid is filtered to.
        obligationCounts,
        obligation,
        // AB#ST-007, criterion 2: Last Updated of the selected grant record.
        selectedUpdatedAt: selected ? store.getGrantUpdatedAt(selected.id) : '',
        ...gridColumnProps(store, req, url),
        // AB#ST-020, criterion 1 (FR-FLT-02): the signed-in user's own saved filters, shown in the "Filters" row.
        savedFilters: savedFiltersFor(store, req),
        // AB#ST-019, FR-FLT-01: the Save Filters As… dialog (?saveFilter=1, or reopened after a refused save) and its notice.
        saveOpen: url.searchParams.get('saveFilter') === '1' || filterNotice !== undefined,
        // AB#PAM-14, U-09.1 G-CON-07 (AC6): the message of a refused POST /contacts (set by the redirect to this page).
        contactError: contactsOnly ? url.searchParams.get('contactError') || undefined : undefined,
        filterNotice,
        // AB#ST-030, criterion 1: the email and phone of each staff name in the role cells (the rows shown).
        assignmentsByGrant: assignmentsOfShown,
        // AB#ST-008, criteria 1-2 (FR-GRT-01, FR-GEN-05): the metric tiles count the Open, Pending and Reopened grants (not the grid filters),
        // AB#R-46, criterion 1. Not drawn on the Contacts By Grant page, so not read there.
        // AB#R-49, criterion 3 (AC4): the assignment tile counts every not-CLOSED grant (listNotClosedGrantIds).
        metricTiles: openGrants && grantMetricTiles(
          store.listActiveGrantIds(),
          store.listActiveGrantAlerts({ names: GRANT_ALERT_TILES.flatMap((t) => t.alerts) }),
          store.savedTileTrends(),
          store.listNotClosedGrantIds()
        ),
        // AB#ST-010, AC1: the Alerts column of each grant shown.
        alertsByGrant: grantAlertsByGrant(store, { grantIds: shownIds }),
        renderers: GRANT_VIEW_RENDERERS,
        // AB#PAM-10, criteria 1-2 / criterion 7: the Contacts view (tabs, Add Recipient Contact) and the panel's keyword search.
        contactsView: url.pathname === CONTACTS_BY_GRANT_PATH,
        assignmentKeyword: (url.searchParams.get('aq') ?? '').slice(0, 100),
      })
    );
    // AB#PAM-11, criteria 1-2 (N-03, AC1): the ticks of the grid (kept in the browser while paging) and the "View N selected" count.
    const selectionScript = contactsOnly ? '' : `<script>${GRANT_SELECTION_SCRIPT}</script>`;
    // AB#PAM-12, AC1 (07-grants.md): the browser title of the Grants page is "Grants".
    return send(200, htmlPage(contactsOnly ? 'Contacts By Grant' : 'Grants', page, url.pathname, selectionScript));
  }

  // AB#ST-015, AC2-AC4 (FR-GRID-05): saves the user's grid columns (PAM_USER_GRID_PREFERENCE) for the grid of the page
  // the user came from. The FAIN link column is always shown, so a choice with no other column is saved as it is
  // (an empty optional-column preference), not replaced by the defaults.
  if (req.method === 'POST' && url.pathname === '/grants/columns') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const body = await readBody(req);
    // Only known column keys are kept.
    const chosen = parseGridColumnKeys(body.getAll('col'));
    // The page the user came from (its filters, page and selected grant); only the grid pages with a picker are accepted.
    let path = '/grants';
    let back = new URLSearchParams();
    try {
      const u = new URL((body.get('returnTo') ?? '').slice(0, 2000) || '/grants', 'http://localhost');
      if (GRID_PAGE_PATHS.includes(u.pathname)) {
        path = u.pathname;
        back = new URLSearchParams(u.search);
      }
    } catch {
      back = new URLSearchParams();
    }
    back.delete('columns');
    back.delete('pick');
    back.delete('colsError');
    store.setGridColumns(user.email, gridIdForPath(path), chosen);
    const qs = back.toString();
    return send(303, '', { Location: `${path}${qs ? `?${qs}` : ''}` });
  }

  // AB#ST-025, criteria 1-3 (FR-EXP-01): the Grants grid exported to .xlsx. The rows are those the grid shows for its search
  // and filters (every page, not only the page on screen), with the columns currently shown, their headers and values.
  if (req.method === 'GET' && url.pathname === '/grants/export') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    const { filters, keyword } = grantFiltersFrom(url.searchParams);
    // AB#ST-025, criterion 1 (FR-GRID-07, FR-GEN-09): a record page (Grant Program, Program Office, Portfolio) exports its
    // Related Grants (record and value); the By Grant view and Grant Detail export every grant that matches.
    const recordParam = url.searchParams.get('record') ?? '';
    const recordKind = RECORD_KINDS.get(recordParam);
    const recordValue = (url.searchParams.get('value') ?? '').slice(0, 200);
    const members =
      recordKind !== undefined && recordValue !== ''
        ? new Set(store.groupRecordGrants(recordKind, recordValue).map((m) => m.id))
        : undefined;
    // AB#ST-009, criterion 4: the export follows the grid's obligation filter (?obligation=), if any.
    const obligation = parseObligationKey(url.searchParams.get('obligation'));
    const now = new Date();
    const rows = store
      .listGrants(filters)
      .filter((g) =>
        matchesGrantKeyword(g, keyword) &&
        (members === undefined || members.has(g.id)) &&
        (obligation === undefined || obligationBucket(g.currentBudgetStart, g.currentBudgetEnd, now) === obligation));
    // AB#ST-025, criterion 4 (pam.export.maxRows): a larger result is not exported; the user is asked to narrow the filters.
    const maxRows = readExportMaxRows();
    if (rows.length > maxRows) {
      const back = members !== undefined
        ? `/${recordParam}${queryFor(filters, undefined, { value: recordValue }, keyword)}`
        : `/grants${queryFor(filters, undefined, {}, keyword)}`;
      return send(422, exportTooLargePage(maxRows, back));
    }
    // The columns shown are the ones saved for this grid (the record page has its own grid id).
    const gridId = members !== undefined ? gridIdForPath(`/${recordParam}`) : GRANT_GRID_ID;
    const { columns, portfolios } = gridColumnProps(store, req, url, gridId);
    const shown = GRANT_GRID_OPTIONAL_COLUMNS.filter((c) => columns.includes(c.key));
    // AB#ST-010, AC1: the Alerts column exports the same alerts as the screen.
    const alertsByGrant = grantAlertsByGrant(store);
    const table: XlsxCell[][] = [
      ['FAIN', ...shown.map((c) => c.label)],
      ...rows.map((g) => [g.fain, ...shown.map((c) => gridCellText(g, c.key, portfolios, alertsByGrant.get(g.id) ?? []))]),
    ];
    // AB#ST-025, criterion 6 (FR-MGT-05): the export is recorded as a user activity event.
    recordUserActivity(store.path, 'export', `Grants grid: ${rows.length} rows (Excel)`, user.email);
    sendWorkbook(res, 'Grants', table);
    return;
  }

  // AB#ST-017, criterion 7 (FR-FLT-05): saves the Financial Summary's Active / All choice of the signed-in user, then returns
  // to Grant Information with that choice shown and the saved message.
  const finSave = /^\/grants\/(\d+)\/financial-summary\/filter$/.exec(url.pathname);

  if (req.method === 'POST' && finSave) {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const grantId = Number(finSave[1]);
    if (!store.getGrant(grantId)) return send(404, 'Not found');
    const body = await readBody(req);
    const filter = parseFinancialFilter(body.get('fin'));
    store.setGridColumns(user.email, FINANCIAL_SUMMARY_GRID_ID, [filter]);
    return send(303, '', { Location: `/grants/${grantId}?tab=info&fin=${filter}&finSaved=1` });
  }

  // AB#ST-017, criterion 7 (FR-EXP-01): the Financial Summary of a grant exported to .xlsx. The rows are those of the toggle
  // (?fin=), with the same values as the screen.
  const finExport = /^\/grants\/(\d+)\/financial-summary\/export$/.exec(url.pathname);

  if (req.method === 'GET' && finExport) {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    const grant = store.getGrant(Number(finExport[1]));
    if (!grant) return send(404, 'Not found');
    const filter = parseFinancialFilter(url.searchParams.get('fin'));
    const rows = financialSummaryRows(store.listFinancialLines(grant.id), filter);
    // AB#ST-025, criterion 4 (pam.export.maxRows): a larger result is not exported; the user is asked to narrow it.
    const maxRows = readExportMaxRows();
    if (rows.length > maxRows) return send(422, exportTooLargePage(maxRows, `/grants/${grant.id}?tab=info&fin=${filter}`));
    // AB#ST-025, criterion 6 (FR-MGT-05): the export is recorded as a user activity event.
    recordUserActivity(store.path, 'export', `Financial Summary: ${rows.length} rows (Excel)`, user.email);
    const table: XlsxCell[][] = [
      ['Document Number', 'Alerts', 'FY', 'CAN', 'PMS Status', 'Obligation Period', 'Authorized Amount', 'Charged Amount', 'Disbursed Amount', 'Expired Amount', 'Remaining Amount'],
      ...rows.map((r) => [
        r.documentNumber,
        r.alerts.join('; '),
        r.fy,
        r.can,
        r.pmsStatuses.join('; '),
        r.obligationPeriod,
        r.authorized,
        r.charged,
        r.disbursed,
        r.expired,
        r.remaining,
      ]),
    ];
    sendWorkbook(res, 'Financial Summary', table);
    return;
  }

  // AB#PAM-24, R-83 criteria 2-4: the Add PAM Note to Selected Grants pop-up. GET opens it for the grants in ?sel=; POST
  // /grants/note-selection takes one FAIN off the list (× button); POST /grants/note saves the note to every grant still listed and
  // returns to the Grants page with its search, filters and page (returnTo). Same auth and same-site check as the other POSTs.
  if (url.pathname === '/grants/note' || url.pathname === '/grants/note-selection') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    if (req.method === 'GET' && url.pathname === '/grants/note') {
      const ids = selectedGrantIds(url.searchParams.getAll('sel'));
      return send(200, notesDialogPage(store, ids, '', '', grantsReturnTo(url.searchParams.get('returnTo'))));
    }
    if (req.method !== 'POST') return NEXT;
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const form = await readBody(req);
    const returnTo = grantsReturnTo(form.get('returnTo'));
    const note = (form.get('note') ?? '').trim();
    const tag = (form.get('tag') ?? '').trim().slice(0, PAM_NOTE_TAG_MAX);
    const ids = selectedGrantIds(form.getAll('sel'));
    if (url.pathname === '/grants/note-selection') {
      const removed = Number(form.get('remove'));
      const kept = ids.filter((id) => id !== removed);
      return send(200, notesDialogPage(store, kept, note, tag, returnTo));
    }
    // AB#PAM-24, R-83 criterion 2 (AC3): the note is refused when empty or too long; the pop-up shows the message.
    if (note === '' || note.length > PAM_NOTE_TEXT_MAX) {
      return send(200, notesDialogPage(store, ids, note, tag, returnTo, 'Enter a note of up to 2000 characters.'));
    }
    // AB#PAM-24, R-83 criterion 3 (AC3): the note is added to every grant still listed (ids that exist).
    const existing = ids.filter((id) => store.getGrant(id) !== undefined);
    store.addPamNoteToGrants(user.email, existing, note, tag);
    // AB#PAM-24, R-83 criterion 4 (AC4): back to the Grants page with its search, filters and page as they were.
    return send(303, '', { Location: returnTo });
  }

  // ST-018 AC1: Grant Detail (read-only) is the By Grant view with the grant selected.
  const grantDetail = /^\/grants\/(\d+)$/.exec(url.pathname);

  if (req.method === 'GET' && grantDetail) {
    const selected = store.getGrant(Number(grantDetail[1]));
    if (!selected) return send(404, 'Not found');
    // AB#ST-021, criterion 1: a fresh open of Grant Detail applies the default saved filter too (same grid).
    const defaulted = defaultSavedFilterLocation(store, req, url);
    if (defaulted !== undefined) return send(303, '', { Location: defaulted });
    // AB#PAM-10, round 2 (story: Grant Detail is its own page): the page draws the grant only. The grants list, its filters,
    // grid and paging are not read or drawn here, so no whole-table list is loaded for this page.
    // AB#PAM-10, round 3 (correctness): the PAM notes are paged in SQL on Grant Information (?page= and ?size=), with the total
    // count, so older notes are reachable through the pager and nothing is cut off silently.
    const onInfoTab = parseGrantDetailTab(url.searchParams.get('tab')) === 'info';
    const notesTotal = onInfoTab ? store.countGrantNotes(selected.id) : 0;
    const notesPaging = gridPaging(url.searchParams, url.pathname, notesTotal, defaultPageSize('other'));
    const noteRows = onInfoTab ? store.listGrantNotes(selected.id, notesPaging.pageSize, notesPaging.win.start) : undefined;
    // AB#R-50, criterion 2: Created By shows the person's name when the email matches a PAM user or contact; otherwise the email.
    const creatorNames = noteRows ? store.displayNamesByEmail(noteRows.map((n) => n.createdBy)) : new Map<string, string>();
    // AB#PAM-24, R-83 criterion 1: the RECIPIENT tab (?notes=recipient) shows the notes of the grant's recipient, matched by UEI.
    // Notes are read from recipient_note only; grant notes are never copied to the recipient.
    const showRecipientNotes = onInfoTab && url.searchParams.get('notes') === 'recipient';
    const recipientUei = showRecipientNotes ? store.getGrantUei(selected.id).trim() : '';
    const recipientRows = recipientUei !== '' ? store.listRecipientNotes(recipientUei, Number.MAX_SAFE_INTEGER) : [];
    const recipientCreators = store.displayNamesByEmail(recipientRows.map((n) => n.createdBy));
    const page = renderToStaticMarkup(
      createElement(ContactsByGrant, {
        selected,
        assignments: store.listAssignments(selected.id),
        // AB#ST-007, criterion 2: Last Updated of the grant record (Grant Detail).
        selectedUpdatedAt: store.getGrantUpdatedAt(selected.id),
        portfolios: store.grantPortfolios(),
        // AB#ST-023, FR-FLT-05: Grant Detail (/grants/:id) is the page the grant is shown on.
        detail: true,
        // AB#ST-013, criterion 1 (FR-GDP-02): the Grant Detail tab (?tab=); Grant Information when none is given.
        tab: parseGrantDetailTab(url.searchParams.get('tab')),
        renderers: GRANT_VIEW_RENDERERS,
        // AB#ST-015, criterion 1 (FR-GDP-04, ROLE ALL_USERS): payment request alert cards at the top of Grant Detail, shown to every
        // user who can open Grant Detail. The Request ID link goes to the Payment Request Detail, which keeps its FEATURE_MPA check.
        paymentRequestAlerts: paymentRequestAlertCardsFor(store, selected.id),
        // AB#ST-016, criteria 1-3 (FR-GDP-05): the right rail (alerts, recipient and UEI details, recent activity).
        rail: grantRailData(store, selected, url),
        // AB#PAM-10, criterion 1 (FR-GDP-02): the PAM notes of the grant (Grant Information only), newest first; one page is read
        // in SQL (LIMIT and OFFSET), with the total and the pager of the notes.
        notes: noteRows?.map((n) => ({ ...n, createdBy: creatorNames.get(n.createdBy.trim().toLowerCase()) ?? n.createdBy })),
        notesTotal,
        notesPaging: onInfoTab ? notesPaging : undefined,
        // AB#PAM-24, R-83 criterion 1: the RECIPIENT tab and the recipient's notes (newest first, the same columns as the grant's).
        notesShowRecipient: showRecipientNotes,
        recipientNotes: recipientRows.map((n) => ({
          id: n.id,
          tag: n.tag,
          text: n.text,
          createdBy: recipientCreators.get(n.createdBy.trim().toLowerCase()) ?? n.createdBy,
          createdAt: n.createdAt,
        })),
        // AB#ST-018, criteria 1-2 (FR-GDP-07): the SF-425 reports of the grant; the "All" toggle (?ffr=all) adds the past ones.
        ffrShowAll: url.searchParams.get('ffr') === 'all',
        ffrReports: store.listFfrReports(selected.id, url.searchParams.get('ffr') === 'all'),
        // AB#ST-017, criteria 1-7 (FR-GDP-06): the Financial Summary lines of the grant; the Active / All toggle (?fin=) defaults to
        // the user's saved choice (Active when none is saved).
        financialLines: store.listFinancialLines(selected.id),
        // AB#PAM-11, criterion 4 (FR-GDP-03, FR-GDP-06): the stored grant amounts and periods, read as recorded.
        financials: store.getGrantStoredFinancials(selected.id),
        financialFilter: url.searchParams.has('fin') ? parseFinancialFilter(url.searchParams.get('fin')) : savedFinancialFilterFor(store, req),
        financialSaved: url.searchParams.get('finSaved') === '1',
        // AB#ST-019, criteria 1-2 (FR-GDP-08): the PAAs of the grant, open ones first; the toggle (?paa=all) adds the completed ones.
        paaShowAll: url.searchParams.get('paa') === 'all',
        paa: paaRowsFor(store.listPostAwardAmendments(selected.id), url.searchParams.get('paa') === 'all', new Date()),
        // AB#ST-020, criteria 1-2 (FR-GDP-09): the NCCs of the grant, open ones first; the toggle (?ncc=all) adds the completed ones.
        nccShowAll: url.searchParams.get('ncc') === 'all',
        ncc: nccRowsFor(store.listNonCompetingContinuations(selected.id), url.searchParams.get('ncc') === 'all', new Date()),
        // AB#PAM-10, criterion 4 (FR-GDP-10): the Contacts tab (primary cards, upcoming and expired assignments, grant associations);
        // read only on that tab.
        grantContacts: parseGrantDetailTab(url.searchParams.get('tab')) === 'contacts'
          ? grantContactsViewFor(store, selected, url.searchParams)
          : undefined,
        // AB#ST-022, criteria 1-3 (FR-GDP-11): the History tab's event log (all events of the grant, newest first) with its
        // Start Date, End Date and Event Type filters; read only on the History tab.
        history: parseGrantDetailTab(url.searchParams.get('tab')) === 'history'
          ? grantHistoryView(selected.id, url.searchParams, store.listGrantActivity(selected.id, Number.MAX_SAFE_INTEGER))
          : undefined,
      })
    );
    return send(200, htmlPage('Grant Detail', page, '/grants'));
  }

  // ST-018 AC1: read-only Grant Program / Program Office / Portfolio pages (grant counts per value).
  const groupPage = /^\/(grant-programs|program-offices|portfolios)$/.exec(url.pathname);

  if (req.method === 'GET' && groupPage) {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    const kind = groupPage[1];
    // AB#ST-028, criterion 1 (PERM-25): no row-level restriction by portfolio or by assignment. The Portfolio values come
    // from every not-closed grant, like the Grant Program and Program Office values below (not only the user's grants).
    const portfolioOf: Record<number, string> = store.grantPortfolios();
    const openGrants = store.listGrants({});
    const values: string[] =
      kind === 'portfolios'
        ? openGrants.map((g) => portfolioOf[g.id] ?? '')
        : openGrants.map((g) => (kind === 'grant-programs' ? g.grantProgram : g.programOffice));
    // AB#ST-003, criterion 2 (FR-GEN-09): ?value= is the record of the clicked value; the value is shown even with no grants.
    const selectedValue = (url.searchParams.get('value') ?? '').slice(0, 200);
    // AB#ST-010, criteria 1-2 (FR-GEN-09): the record page of the clicked value, with a Summary card and a Related Grants grid.
    if (selectedValue !== '') {
      const recordKind: GroupRecordKind = kind === 'grant-programs' ? 'grantProgram' : kind === 'program-offices' ? 'programOffice' : 'portfolio';
      const members = store.groupRecordGrants(recordKind, selectedValue);
      const memberIds = new Set(members.map((m) => m.id));
      // The Summary card reads every related grant; the Related Grants grid reads them after the Grants filters (FR-GRID).
      const related = openGrants.filter((g) => memberIds.has(g.id));
      // AB#ST-012, FR-GRID-02: the Related Grants filters are multi-select (see grantFiltersFrom).
      const { filters, keyword } = grantFiltersFrom(url.searchParams);
      // AB#ST-011, criterion 2 (FR-GRID-01): the Related Grants keyword search.
      const grants = store.listGrants(filters, openGrants).filter((g) => memberIds.has(g.id) && matchesGrantKeyword(g, keyword));
      // The selected grant (its assignments panel) must belong to this record.
      const gid = Number(url.searchParams.get('grant'));
      const selected = Number.isInteger(gid) && gid > 0 && memberIds.has(gid) ? store.getGrant(gid) : undefined;
      const kindLabel = kind === 'grant-programs' ? 'Grant Program' : kind === 'program-offices' ? 'Program Office' : 'Portfolio';
      // AB#ST-013, FR-GRID-03: the Related Grants grid pages 20 rows at a time by default.
      const paging = gridPaging(url.searchParams, url.pathname, grants.length, defaultPageSize('other'));
      const shownIds = grants.slice(paging.win.start, paging.win.end).map((g) => g.id);
      const page = renderToStaticMarkup(
        createElement(GroupRecordPage, {
          kindLabel,
          name: selectedValue,
          pagePath: `/${kind}`,
          summaryPortfolios: members.map((m) => m.portfolio),
          programOffices: related.map((g) => g.programOffice),
          gsModules: related.map((g) => g.gsModule),
          grants,
          filters,
          keyword,
          filterOptions: grantFilterOptions(store, filters),
          paging,
          selected,
          assignments: selected ? store.listAssignments(selected.id) : [],
          // AB#ST-015, FR-GRID-05: the Related Grants grid has its own column choice (grid id = its page).
          ...gridColumnProps(store, req, url, gridIdForPath(`/${kind}`)),
          // AB#ST-030, criterion 1: the email and phone of each staff name in the role cells.
          assignmentsByGrant: assignmentsOfGrants(store, shownIds),
          // AB#ST-010, AC1: the Alerts column of each related grant shown.
          alertsByGrant: grantAlertsByGrant(store, { grantIds: shownIds }),
        })
      );
      // The page title is a fixed label (the value is shown escaped in the page body).
      return send(200, htmlPage(`${kindLabel} Record`, page, `/${kind}`));
    }
    const counts = new Map<string, number>();
    for (const v of values) {
      if (selectedValue !== '' && v !== selectedValue) continue;
      counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    if (selectedValue !== '' && !counts.has(selectedValue)) counts.set(selectedValue, 0);
    const title = kind === 'grant-programs' ? 'Grant Programs' : kind === 'program-offices' ? 'Program Offices' : 'Portfolios';
    // AB#ST-010, criterion 1 (FR-GEN-09): each value links to its record page (?value= carries the clicked value).
    const recordHref = kind === 'grant-programs' ? grantProgramHref : kind === 'program-offices' ? programOfficeHref : portfolioHref;
    const sortedCounts = [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    // AB#ST-013, FR-GRID-03: one page of the values (20 at a time by default), with its paging controls below the table.
    const paging = gridPaging(url.searchParams, url.pathname, sortedCounts.length, defaultPageSize('other'));
    const rows = sortedCounts
      .slice(paging.win.start, paging.win.end)
      .map(([v, n]) =>
        createElement('tr', { key: v },
          createElement('td', null, v === '' ? '(none)' : createElement('a', { href: recordHref(v) }, v)),
          createElement('td', null, String(n)))
      );
    const page = renderToStaticMarkup(
      createElement('main', null,
        createElement('h1', null, title),
        createElement('table', null,
          createElement('thead', null, createElement('tr', null,
            createElement('th', { scope: 'col' }, title.replace(/s$/, '')),
            createElement('th', { scope: 'col' }, 'Grants'))),
          createElement('tbody', null, ...rows)),
        createElement(Pager, { idPrefix: 'group', label: `${title} pages`, total: sortedCounts.length, ...paging }))
    );
    return send(200, htmlPage(title, page, '/grants'));
  }

  // AB#ST-003, criterion 1 (FR-GEN-03): a FAIN shown without its grant id opens Grant Detail; the grant is found by its FAIN.
  if (req.method === 'GET' && url.pathname === '/grant-detail') {
    const fain = (url.searchParams.get('fain') ?? '').slice(0, 100);
    // AB#P-01, criterion 6 (FR-GEN-03): a closed grant is found too (no status default).
    const grant = fain === '' ? undefined : store.listGrants({ status: [] }).find((g) => g.fain === fain);
    if (!grant) return send(404, 'Not found');
    return send(303, '', { Location: `/grants/${grant.id}` });
  }

  // AB#R-74, criterion 1 (story: edit assignments only from the Assignment report): the single-grant Edit Grantor Assignment page
  // (/grants/:id/edit-assignment) is removed. Its GET and POST fall through to NEXT (not found).

  // AB#PAM-11, criteria 1-3 (N-03, AC1-AC3, FR-GDP-09, FR-CON-05): Edit Grantor Assignment for the grants ticked on the Assignment
  // report (AB#R-74). Only MGM grants are shown and saved. Each selected grant gets one new assignment with a start
  // date, written to the grant history. Refused while pam.feature.assignmentEdit is off.
  if (url.pathname === '/grants/edit-assignments' && (req.method === 'GET' || req.method === 'POST')) {
    if (!isAssignmentEditEnabled()) return send(404, 'Not found');
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    // Only grants that exist and are MGM grants are kept.
    const reassignable = (ids: number[]): GrantRow[] =>
      ids.flatMap((id) => {
        const g = store.getGrant(id);
        return g !== undefined && g.gsModule === REASSIGNABLE_GS_MODULE ? [g] : [];
      });
    const show = (grants: GrantRow[], errors: Record<string, string> = {}, saved = false, status = 200, values?: Record<string, BulkGrantorAssignmentValues>, skipped = 0, returnTo?: string) =>
      send(status, htmlPage('Edit Grantor Assignment',
        renderToStaticMarkup(createElement(BulkEditGrantorAssignment, { grants, skipped, errors, saved, values, returnTo })),
        '/grants', saved ? `<script>${CLEAR_GRANT_SELECTION_SCRIPT}</script>` : ''));
    if (req.method === 'GET') {
      const ids = selectedGrantIds(url.searchParams.getAll('grants'));
      // AB#R-74, criterion 2: with no grant ticked the editor opens with no grants (its empty message), as before.
      const grants = ids.length === 0 ? [] : reassignable(ids);
      return show(grants, {}, false, 200, undefined, ids.length - grants.length, reportReturnTo(url.searchParams.get('returnTo')));
    }
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const body = await readBody(req, 100_000);
    const submitted = selectedGrantIds(body.getAll('grant'));
    // AB#R-74, criterion 3 (PERM-16): a change for any grant that is not an MGM grant (or does not exist) is refused.
    const grants = reassignable(submitted);
    if (grants.length !== submitted.length) {
      return send(403, 'Grantor assignments can be edited only for MGM grants.');
    }
    // AB#R-74, criterion 5: Cancel and Save return to the Assignment report with its filters (when the report sent the grants).
    const returnTo = reportReturnTo(body.get('returnTo'));
    const fieldsOf = (id: number): BulkGrantorAssignmentValues => ({
      role: body.get(`role-${id}`) ?? '',
      name: body.get(`name-${id}`) ?? '',
      phone: body.get(`phone-${id}`) ?? '',
      email: body.get(`email-${id}`) ?? '',
      startDate: body.get(`start-${id}`) ?? '',
    });
    const redisplay = Object.fromEntries(grants.map((g) => [String(g.id), fieldsOf(g.id)]));
    // Server-side checks of every row (role, name, phone, email, start date); errors are keyed "<grantId>.<field>".
    const errors = store.addGrantorAssignments(grants.map((g) => ({ grantId: g.id, ...fieldsOf(g.id) })), user.name);
    if (errors) return show(grants, errors, false, 400, redisplay, 0, returnTo);
    // AB#ST-059 / ST-016 AC1: the same upstream write-back as the single-grant edit, for each grant (see that route).
    if (isUpstreamWritebackEnabled()) {
      for (const g of grants) {
        const ok = await writebackWithRetry(
          upstream,
          { grantId: g.id, fain: g.fain, assignments: store.listGrantorAssignments(g.id) },
          (attempt, message) => store.logWritebackError(g.id, attempt, message)
        );
        if (!ok) {
          return show(grants, { form: 'The assignment could not be sent to the upstream system. The failure has been logged.' }, false, 502, redisplay, 0, returnTo);
        }
      }
    }
    // AB#R-74, criterion 5: Save returns to the report with its filters.
    if (returnTo !== undefined) return send(303, '', { Location: returnTo });
    return show([], {}, true);
  }

  const exportMatch =/^\/grants\/(\d+)\/export$/.exec(url.pathname);

  if (req.method === 'GET' && exportMatch) {
    const grant = store.getGrant(Number(exportMatch[1]));
    if (!grant) return send(404, 'Not found');
    // AB#ST-025, criterion 6 (FR-MGT-05): every export is recorded as a user activity event.
    const exporter = currentUser(req);
    if (exporter) recordUserActivity(store.path, 'export', `Assignments panel: grant ${grant.id} (Excel)`, exporter.email);
    // AB#ST-025, criteria 1-2: the Assignments panel's columns; the start and end dates are written as dates.
    // AB#PAM-10, criterion 7 (round 4, correctness): the panel's search (aq) narrows the export to the rows the panel shows.
    const aqNeedle = (url.searchParams.get('aq') ?? '').slice(0, 100).trim().toLowerCase();
    const table: XlsxCell[][] = [
      ['Role', 'Name', 'Phone', 'Email', 'Start Date', 'End Date'],
      ...store
        .listAssignments(grant.id)
        .filter((a) => aqNeedle === '' || matchesAssignmentKeyword(a, aqNeedle))
        .map((a) => [a.role, a.name, a.phone, a.email, dateOrText(a.startDate), dateOrText(a.endDate)]),
    ];
    sendWorkbook(res, 'Assignments', table);
    return;
  }

  return NEXT;
}
