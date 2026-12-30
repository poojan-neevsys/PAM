import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { assignmentRoleLabel } from '../ContactsByGrant';
import { dateOrText, readExportMaxRows } from '../xlsxExport';
import type { XlsxCell } from '../xlsxExport';
import { EMPTY_VALUE } from '../emptyValue';
import { recordUserActivity } from '../userActivity';
import { CONTACTS_BY_RECIPIENT_EXPORT_PATH, CONTACTS_BY_RECIPIENT_LIST_EXPORT_PATH, CONTACTS_BY_RECIPIENT_PATH, ContactsByRecipient, NAMELESS_RECIPIENT_KEY_PREFIX, matchesAssignmentKeyword, recipientDisplayName, recipientMatchesKeyword, sortRecipientRows, recipientSelectionKey, recipientUei } from '../ContactsByRecipient';
import { RecipientGrid } from '../RecipientGridView';
import { RECIPIENT_GRID_ALERTS } from '../alertCatalogue';
import { RECIPIENT_GRID_DEFAULT_ALERTS, daysFromExpiration, parseRecipientGridTab, recipientGridName } from '../recipientGrid';
import { easternToday } from '../stores/sf425';
import { sortAlertsByDisplayOrder } from '../PaymentRequestsQueue';
import { reportSortFrom } from '../ReportGridControls';
import type { RecipientGridFilters, RecipientGridRow, RecipientGridTab } from '../recipientGrid';
import { recipientMetricsFromAggregates } from '../recipientMetrics';
import { ContactStore, GRANT_ROLES, GRANT_STATUS_OPTIONS } from '../contactStore';
import type { Assignment, GrantFilters, RecipientFilters, RecipientGridGroup, RecipientRow } from '../contactStore';
import { GrantHistorySection, recipientHistoryView } from '../GrantHistory';
import { AddPamNoteDialog } from '../AddPamNoteDialog';
import { stateName } from '../GrantDetailRightRail';
import { RECIPIENT_RECENT_ACTIVITY_LIMIT, RecipientContactsSection, RecipientDetailFrame, RecipientInformation, RecipientNotesSection, recipientNotesView } from '../RecipientDetail';
import type { RecipientSummary } from '../RecipientDetail';
import { contactsShell } from '../layout';
import { defaultPageSize, gridPaging, parsePage } from '../Pager';
import { currentGroups, currentUser, isSameSiteRequest } from './access';
import { NEXT, RouteContext, distinctSorted, exportTooLargePage, multiParam, readBody, sendWorkbook, textOrDash } from './context';
import { assignmentsOfGrants, grantFilterChoices, reportFilterLists } from './grantHelpers';

// AB#ST-012, FR-GRID-02: the choices of each Recipients filter.
// AB#PAM-11, criteria 2-3 (AC2, AC3): Region, Grant Program and Program Office come from the reference lists, narrowed by the
// picked Region and Program Office (grantFilterChoices), so they show even when no grant matches.
function recipientFilterOptions(store: ContactStore, filters: RecipientFilters): Record<string, string[]> {
  const choices = grantFilterChoices(store, { region: filters.region, programOffice: filters.programOffice }).options;
  return {
    recipient: distinctSorted(store.listOpenRecipientNames()),
    portfolio: distinctSorted(store.listGrantPortfolios()),
    region: choices.region ?? [],
    grantProgram: choices.grantProgram ?? [],
    programOffice: choices.programOffice ?? [],
    // AB#ST-012, FR-GRID-02: State/Territory and Business Type choices of the not-closed grants.
    recipientState: distinctSorted(store.listGrantFilterValues('recipientState')),
    businessType: distinctSorted(store.listGrantFilterValues('businessType')),
  };
}

// AB#ST-024, FR-REC-02: the Recipients grid filters of a request (repeated parameters, see multiParam).
// AB#PAM-10, criterion 1: a request with no Alert value has no Alert selection; the default is applied by recipientGridDefaultLocation
// on a fresh open only, so Clear Filters and the clear icon really clear the Alert filter.
export function recipientGridFiltersFrom(p: URLSearchParams): RecipientGridFilters {
  return {
    portfolio: multiParam(p, 'portfolio'),
    region: multiParam(p, 'region'),
    grantProgram: multiParam(p, 'grantProgram'),
    programOffice: multiParam(p, 'programOffice'),
    recipientState: multiParam(p, 'recipientState'),
    businessType: multiParam(p, 'businessType'),
    alert: multiParam(p, 'alert'),
  };
}

// AB#PAM-15, G-REC-11 (AC1): a fresh open of the Recipients grid (no query string) is redirected to the same grid with the default
// ALERT selection. Any query (tab, filters, search, Clear Filters) is shown as requested, so the default never comes back on its own.
function recipientGridDefaultLocation(url: URL): string | undefined {
  if (url.search !== '') return undefined;
  const p = new URLSearchParams();
  for (const a of RECIPIENT_GRID_DEFAULT_ALERTS) p.append('alert', a);
  return `${url.pathname}?${p.toString()}`;
}

// AB#PAM-10, round 4 (FR-REC-02): one Recipients grid row from a grouped recipient read in SQL: the display name (the MSG-08 text
// for a UEI without a name), the days to the UEI expiration and the alerts (BR-ALR-01 order; the text joins them with commas).
// AB#PAM-15, G-REC-17 (AC2): the alerts are in display order.
function recipientGridRowOf(g: RecipientGridGroup, today: string): RecipientGridRow {
  const alerts = sortAlertsByDisplayOrder([...g.alerts]);
  return {
    name: recipientGridName(g.name, g.uei),
    named: g.name !== '',
    // AB#PAM-24, R-80 criterion 2: the State/Territory is shown spelled out ("California"), on the grid and its export.
    recipientState: stateName(g.recipientState),
    businessType: g.businessType,
    activeGrants: g.activeGrants,
    closedGrants: g.closedGrants,
    uei: g.uei,
    daysFromExpiration: daysFromExpiration(g.expiration, today),
    alerts,
    alert: alerts.join(', '),
  };
}

// AB#PAM-10, round 4 (FR-REC-02): the choices of each Recipients grid filter, read in SQL (distinct values, sorted here).
// AB#PAM-11, criteria 2, 4 (AC2, AC4): Portfolio, Region, Grant Program, Program Office and Alert come from the reference lists.
function recipientGridChoices(store: ContactStore): Record<string, string[]> {
  const fromGrid = Object.fromEntries(Object.entries(store.listRecipientGridChoices()).map(([k, list]) => [k, distinctSorted(list)]));
  const lists = reportFilterLists(store);
  return {
    ...fromGrid,
    portfolio: lists.portfolio,
    region: lists.region,
    grantProgram: lists.grantProgram,
    programOffice: lists.programOffice,
    // AB#R-26, criterion 3: the ALERT filter lists only the six recipient alerts, in BR-ALR-01 order.
    alert: [...RECIPIENT_GRID_ALERTS],
  };
}

// AB#R-81, criterion 3: a real calendar date in yyyy-mm-dd (impossible dates such as 2026-99-99 are refused).
function isRealCalendarDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// AB#ST-012, FR-GRID-02: the Recipients filters of a request (repeated parameters, see multiParam).
function recipientFiltersFrom(p: URLSearchParams): RecipientFilters {
  return {
    recipient: multiParam(p, 'recipient'),
    portfolio: multiParam(p, 'portfolio'),
    region: multiParam(p, 'region'),
    grantProgram: multiParam(p, 'grantProgram'),
    programOffice: multiParam(p, 'programOffice'),
    // AB#ST-012, FR-GRID-02: State/Territory and Business Type multi-selects.
    recipientState: multiParam(p, 'recipientState'),
    businessType: multiParam(p, 'businessType'),
  };
}

// AB#PAM-24, R-80 criterion 2: the Related Grants Status choices picked on a fresh open (Closed is not picked).
// The stored status is "Reopened" (GrantRow.status), shown as Re-opened.
const RELATED_GRANTS_DEFAULT_STATUSES: string[] = ['Open', 'Pending', 'Reopened'];

// AB#PAM-10, round 4 (criteria 5, 11; performance): a recipient with the UEI of its label (read from its first grant, for a nameless
// recipient only). The rows of a page get it here, not the whole recipient list.
type RecipientWithUei = RecipientRow & { uei?: string };

function withRecipientUei(store: ContactStore, recipients: RecipientRow[]): RecipientWithUei[] {
  return recipients.map((r): RecipientWithUei => {
    if (r.name.trim() !== '') return r;
    const firstGrant = r.grants[0];
    return { ...r, uei: firstGrant ? store.grantRecipientDetails(firstGrant.id).uei : '' };
  });
}

// AB#PAM-10, round 4 (criteria 5, 11, correctness): the recipient selected by its row key (recipient_open=, see recipientSelectionKey).
// A named recipient is read by its exact name; a nameless one by its UEI (the key's prefix), so its panel can open.
function recipientOfSelection(store: ContactStore, key: string): RecipientWithUei | undefined {
  if (key === '') return undefined;
  if (!key.startsWith(NAMELESS_RECIPIENT_KEY_PREFIX)) {
    return store.listRecipients({ recipient: key }).find((r) => r.name === key);
  }
  const uei = key.slice(NAMELESS_RECIPIENT_KEY_PREFIX.length);
  return withRecipientUei(store, store.listRecipients({})).find((r) => r.name.trim() === '' && recipientUei(r) === uei);
}

// AB#PAM-10, round 4 (criterion 7): the Assignments panel groups of a selected recipient, by FAIN. A named recipient reads its
// assignments by name; a nameless one reads them grant by grant.
function recipientPanelGroups(store: ContactStore, recipient: RecipientWithUei): { fain: string; assignments: Assignment[] }[] {
  if (recipient.name.trim() !== '') return store.listRecipientAssignments(recipient.name);
  return recipient.grants.map((g) => ({ fain: g.fain, assignments: store.listAssignments(g.id) }));
}

// AB#R-81, criteria 3-4: the Add PAM Note pop-up, shown on any Recipient Detail tab when the link has addNote=1. Its × and Cancel
// return to the same tab. A refused note comes back with noteError=1 (see POST /recipient-detail/note).
function addNoteDialogFor(url: URL, name: string, noteUei: string) {
  if (url.searchParams.get('addNote') !== '1') return null;
  const closeParams = new URLSearchParams(url.searchParams);
  closeParams.delete('addNote');
  closeParams.delete('noteError');
  const error = url.searchParams.get('noteError') === '1'
    ? 'Enter a note of up to 2000 characters and a tag of up to 50 characters. A task needs a Task Due Date.'
    : undefined;
  return createElement(AddPamNoteDialog, { recipientName: name, uei: noteUei, closeHref: `${url.pathname}?${closeParams.toString()}`, error });
}

export async function recipientRoutes({ req, res, url, send, store }: RouteContext): Promise<unknown> {
  // AB#ST-025, criteria 1-4, 6 (FR-EXP-01): the Recipients grid exported to .xlsx (every recipient that matches the filters).
  if (req.method === 'GET' && url.pathname === '/recipients/export') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    // AB#PAM-10, criterion 6: the export holds the rows the grid shows for its tab, search and filters (the same rows as the screen).
    const tab = parseRecipientGridTab(url.searchParams.get('tab'));
    const keyword = (url.searchParams.get('q') ?? '').slice(0, 100);
    const filters = recipientGridFiltersFrom(url.searchParams);
    const today = easternToday();
    // AB#PAM-10, round 4 (NFR-PRF): the row count is read in SQL first; the rows are read only when the export is within the limit.
    const maxRows = readExportMaxRows();
    const total = store.countRecipientGridGroups(filters, tab, keyword);
    if (total > maxRows) return send(422, exportTooLargePage(maxRows, '/recipients'));
    const recipients = store.listRecipientGridPage(filters, tab, keyword, { limit: total, offset: 0 }).map((g) => recipientGridRowOf(g, today));
    // AB#ST-025, criterion 6 (FR-MGT-05): the export is recorded as a user activity event.
    recordUserActivity(store.path, 'export', `Recipients grid: ${recipients.length} rows (Excel)`, user.email);
    const table: XlsxCell[][] = [
      ['Recipient', 'State/Territory', 'Business Type', 'Active Grants', 'Closed Grants', 'UEI', 'Days from Expiration', 'Alert'],
      ...recipients.map((r) => [
        textOrDash(r.name),
        textOrDash(r.recipientState),
        textOrDash(r.businessType),
        r.activeGrants,
        r.closedGrants,
        textOrDash(r.uei),
        r.daysFromExpiration === null ? EMPTY_VALUE : r.daysFromExpiration,
        textOrDash(r.alert),
      ]),
    ];
    sendWorkbook(res, 'Recipients', table);
    return;
  }

  // AB#ST-024, FR-REC-02 (criteria 1-4): the Recipients grid with its Active and All tabs, filters, search and paging.
  // /recipients is the Recipients entry point (navigation); /recipient-grid serves the same grid.
  // Counts (BR-GEN-11): Active Grants = grants not CLOSED, Closed Grants = CLOSED grants.
  if (req.method === 'GET' && (url.pathname === '/recipients' || url.pathname === '/recipient-grid')) {
    // AB#PAM-15, G-REC-11 (AC1): a fresh open gets the default ALERT selection (ACTIVE and ALL).
    const defaultLocation = recipientGridDefaultLocation(url);
    if (defaultLocation !== undefined) return send(302, '', { Location: defaultLocation });
    const filters = recipientGridFiltersFrom(url.searchParams);
    const tab = parseRecipientGridTab(url.searchParams.get('tab'));
    const keyword = (url.searchParams.get('q') ?? '').slice(0, 100);
    const today = easternToday();
    // AB#PAM-10, round 4 (NFR-PRF): the filters, search, tab, sort and paging run in SQL; only the rows of the page are read.
    const total = store.countRecipientGridGroups(filters, tab, keyword);
    // AB#ST-013, FR-GRID-03: the grid pages 20 rows at a time by default; the tab links keep the filters and the search.
    const paging = gridPaging(url.searchParams, url.pathname, total, defaultPageSize('other'));
    // AB#PAM-15, G-REC-14 / G-REC-15 (AC1, AC2): the sort (default Recipient ascending); the sort runs in SQL with the paging.
    const sort = reportSortFrom(url.pathname + url.search, 'recipient', 'asc');
    const rows = store
      .listRecipientGridPage(filters, tab, keyword, { limit: paging.win.end - paging.win.start, offset: paging.win.start }, sort)
      .map((g) => recipientGridRowOf(g, today));
    const tabBase = new URLSearchParams(url.searchParams);
    tabBase.delete('tab');
    tabBase.delete('page');
    tabBase.delete('size');
    const tabHref = (t: RecipientGridTab) => {
      const p = new URLSearchParams(tabBase);
      p.set('tab', t);
      return `${url.pathname}?${p.toString()}`;
    };
    // AB#ST-023, criteria 1-2 (FR-REC-01): the Total Recipients and Average Grants tiles and the two donuts, from the recipients with
    // active grants. Both are counted in SQL (ContactStore.recipientMetricAggregates); no grant list is read for the page.
    const metrics = recipientMetricsFromAggregates(store.recipientMetricAggregates());
    const page = renderToStaticMarkup(
      createElement(RecipientGrid, {
        rows,
        total,
        tab,
        tabHref,
        filters,
        keyword,
        options: recipientGridChoices(store),
        paging,
        path: url.pathname,
        metrics,
        sort,
      })
    );
    return send(200, contactsShell('Recipients', page));
  }

  // AB#R-81, criterion 4: adds a PAM note to a recipient (recipient_note, keyed by UEI). The checks are those of POST /home/note.
  // On success it returns to the Notes tab, with the new note at the top (New To Old).
  if (req.method === 'POST' && url.pathname === '/recipient-detail/note') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    const src = [req.headers.origin, req.headers.referer].find((v) => typeof v === 'string' && v !== '') as string | undefined;
    let sameSite = false;
    if (src) {
      try {
        sameSite = new URL(src).host.toLowerCase() === String(req.headers.host ?? '').toLowerCase();
      } catch {
        sameSite = false;
      }
    } else {
      sameSite = req.headers['sec-fetch-site'] === 'same-origin';
    }
    if (!sameSite) return send(403, 'Forbidden');
    const body = await readBody(req);
    const name = (body.get('name') ?? '').trim().slice(0, 200);
    const uei = (body.get('uei') ?? '').trim().slice(0, 100);
    const note = (body.get('note') ?? '').trim();
    const tag = (body.get('tag') ?? '').trim();
    // AB#R-81, criterion 3: a task has a Task Due Date (yyyy-mm-dd); a plain note has none.
    const isTask = body.get('task') === '1';
    const dueDate = isTask ? (body.get('dueDate') ?? '').trim() : '';
    // AB#R-81, criterion 3: the Task Due Date must be a real calendar date (yyyy-mm-dd), not only the right shape.
    const dueOk = !isTask || isRealCalendarDate(dueDate);
    const recipientQuery = (extra: Record<string, string>) => {
      const p = new URLSearchParams({ name });
      if (uei !== '') p.set('uei', uei);
      p.set('tab', 'notes');
      for (const [k, v] of Object.entries(extra)) p.set(k, v);
      return `/recipient-detail?${p.toString()}`;
    };
    if (name === '' || uei === '' || note === '' || note.length > 2000 || tag.length > 50 || !dueOk) {
      return send(303, '', { Location: recipientQuery({ addNote: '1', noteError: '1' }) });
    }
    store.addRecipientNote(user.email, uei, note, tag, isTask ? dueDate : null);
    return send(303, '', { Location: recipientQuery({}) });
  }

  // AB#R-82: the note actions of the Notes tab (Edit, Delete, Follow Up, Mark Complete). The same rules as the NoteActions links:
  // Edit = the author only; Delete = the author or OGM Tech (the note is hidden, its record kept); Follow Up = any user, one level only
  // (a reply has no Follow Up); Complete = any user, on a task (saves who and when). A refused user gets 403.
  const noteAction = /^\/recipient-detail\/note\/(edit|delete|follow-up|complete)$/.exec(url.pathname);
  if (req.method === 'POST' && noteAction) {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const body = await readBody(req);
    const name = (body.get('name') ?? '').trim().slice(0, 200);
    const uei = (body.get('uei') ?? '').trim().slice(0, 100);
    const id = Number((body.get('id') ?? '').trim());
    if (name === '' || uei === '' || !Number.isSafeInteger(id) || id <= 0) return send(400, 'Bad request');
    const existing = store.recipientNoteForAction(id, uei);
    if (!existing) return send(404, 'Not found');
    const actor = user.email.trim().toLowerCase();
    const isAuthor = existing.createdBy === actor;
    // OGM Tech users are the OGM_TECH_USERS group (see access.ts).
    const isOgmTech = currentGroups(req).has('OGM_TECH_USERS');
    const action = noteAction[1];
    if (action === 'edit' || action === 'follow-up') {
      const text = (body.get('note') ?? '').trim();
      const tag = (body.get('tag') ?? '').trim();
      if (text === '' || text.length > 2000 || tag.length > 50) return send(400, 'Bad request');
      if (action === 'edit') {
        if (!isAuthor) return send(403, 'Forbidden');
        store.updateRecipientNote(id, text, tag);
      } else {
        if (existing.parentId !== null) return send(403, 'Forbidden');
        store.addRecipientReply(user.email, uei, id, text, tag);
      }
    } else if (action === 'delete') {
      if (!isAuthor && !isOgmTech) return send(403, 'Forbidden');
      store.hideRecipientNote(id);
    } else {
      if (existing.taskStatus === '') return send(400, 'Bad request');
      const completed = existing.taskStatus.toLowerCase() !== 'completed';
      store.setRecipientTaskCompletion(id, user.email, completed);
    }
    const p = new URLSearchParams({ name });
    if (uei !== '') p.set('uei', uei);
    p.set('tab', 'notes');
    return send(303, '', { Location: `/recipient-detail?${p.toString()}` });
  }

  // AB#ST-003, criterion 6 (FR-GEN-03): Recipient Detail. The recipient's grants (expanded) and its Assignments panel.
  // AB#PAM-10, criteria 2-5 (FR-REC-03, FR-REC-04, FR-REC-05): Recipient Detail is its own page with the tabs Recipient Information
  // (default), Contacts (?tab=contacts) and History (?tab=history). A recipient is its name and, when the link gives one, its UEI
  // (criterion 5). Every read is limited to that recipient in SQL.
  if (req.method === 'GET' && url.pathname === '/recipient-detail') {
    const name = (url.searchParams.get('name') ?? '').trim().slice(0, 200);
    const uei = url.searchParams.has('uei') ? (url.searchParams.get('uei') ?? '').trim().slice(0, 100) : undefined;
    const scope = { exactRecipient: name, exactUei: uei };
    // AB#PAM-10, criterion 3 (NFR-PRF): the grant count and the first grant are read in SQL; no grant list is loaded for this page.
    const grantSummary = store.recipientGrantSummary(name, uei);
    if (grantSummary.count === 0 || grantSummary.firstGrantId === undefined) return send(404, 'Not found');
    // AB#R-81, criteria 3-4: PAM notes are kept by UEI. A link with no UEI uses the recipient's UEI from its first grant.
    const noteUei = uei || store.grantRecipientDetails(grantSummary.firstGrantId).uei;
    const tab = url.searchParams.get('tab');
    // AB#ST-027, criteria 1-2 (FR-REC-05): the History tab is the recipient's event log, with the same filters as the Grant Detail
    // History tab (FR-GDP-11). Read only.
    if (tab === 'history') {
      // AB#PAM-10, criterion 5 (FR-REC-05): only the events of this recipient's own grants (its name and UEI) are shown, so a
      // recipient with the same name and another UEI keeps its history apart. Recipient-record events are kept only when
      // the link names no UEI and the name is the recipient's own.
      // The store reads the grant events of this name and UEI only (grants by SQL scope); recipient-record events need no UEI.
      const recipientEvents = store.listRecipientActivity(name, uei).filter(
        (e) => e.recordType === 'grant' || (e.recordType === 'recipient' && uei === undefined && e.recordId === name)
      );
      // AB#R-81, criterion 3 / item 7: the History tab keeps the page frame (its buttons and tabs) with the History section inside.
      const historyPage = renderToStaticMarkup(
        createElement(
          RecipientDetailFrame,
          { name, uei, active: 'history' },
          createElement(GrantHistorySection, { view: recipientHistoryView(name, url.searchParams, recipientEvents, uei) }),
          addNoteDialogFor(url, name, noteUei)
        )
      );
      return send(200, contactsShell('Recipient Detail', historyPage));
    }
    // AB#R-81, criteria 2, 4: the Notes tab. The PAM notes of this recipient (by UEI), with the search and filters, New To Old by default.
    if (tab === 'notes') {
      const total = store.countRecipientNotes(noteUei);
      const notesView = recipientNotesView(store.listRecipientNotes(noteUei, total), url.searchParams);
      // AB#R-82: the signed-in viewer (the same author and OGM Tech checks as the POST route) and the open note step, if any.
      const viewer = currentUser(req);
      const noteUser = { id: viewer ? viewer.email.trim().toLowerCase() : '', isOgmTech: currentGroups(req).has('OGM_TECH_USERS') };
      const openNoteId = (key: string): number | undefined => {
        const v = Number(url.searchParams.get(key) ?? '');
        return Number.isSafeInteger(v) && v > 0 ? v : undefined;
      };
      const notesPage = renderToStaticMarkup(
        createElement(
          RecipientDetailFrame,
          { name, uei, active: 'notes' },
          createElement(RecipientNotesSection, {
            view: notesView,
            today: easternToday(),
            hiddenFields: uei === undefined ? { name } : { name, uei },
            path: url.pathname,
            user: noteUser,
            noteUei,
            editNoteId: openNoteId('editNote'),
            replyNoteId: openNoteId('replyNote'),
            deleteNoteId: openNoteId('deleteNote'),
          }),
          addNoteDialogFor(url, name, noteUei)
        )
      );
      return send(200, contactsShell('Recipient Detail', notesPage));
    }
    // AB#PAM-10, criterion 4 (FR-REC-04): the Contacts tab, read in SQL for this recipient only.
    if (tab === 'contacts') {
      const contactsPage = renderToStaticMarkup(
        createElement(
          RecipientDetailFrame,
          { name, uei, active: 'contacts' },
          createElement(RecipientContactsSection, { contacts: store.listRecipientContacts(name, uei) }),
          addNoteDialogFor(url, name, noteUei)
        )
      );
      return send(200, contactsShell('Recipient Detail', contactsPage));
    }
    // AB#PAM-10, criteria 2-3 (FR-REC-03): the Recipient Information tab. The summary card and UEI status come from the recipient's
    // grant record; the related grants are one page read in SQL with the Status and Alert filters (no filter: every status).
    const details = store.grantRecipientDetails(grantSummary.firstGrantId);
    // AB#PAM-15, G-RDP-06 (AC1): Active Grants, Closed Grants and Last Modified of the recipient's grants.
    const counts = store.recipientGrantCounts(name, uei);
    const summary: RecipientSummary = {
      name,
      uei: details.uei,
      // AB#PAM-24, R-80 criterion 1: the State/Territory spelled out.
      recipientState: stateName(details.recipientState),
      businessType: details.businessType,
      ein: details.ein,
      activeGrants: counts.activeGrants,
      closedGrants: counts.closedGrants,
      lastModified: counts.lastModified,
      ueiRegistrationStatus: details.ueiRegistrationStatus,
      ueiExpirationDate: details.ueiExpirationDate,
    };
    // AB#PAM-24, R-80 criterion 2: a fresh open has Open, Pending and Reopened picked, so Closed grants are hidden until Closed is added.
    const statusParam = multiParam(url.searchParams, 'status');
    const statusFilter = (url.searchParams.has('status') ? statusParam : RELATED_GRANTS_DEFAULT_STATUSES).filter((s) => GRANT_STATUS_OPTIONS.includes(s));
    const alertFilter = multiParam(url.searchParams, 'alert');
    // AB#PAM-24, R-80 criteria 3-4: the Search text and the FAIN sort (ascending unless sort=desc).
    const search = (url.searchParams.get('q') ?? '').slice(0, 100).trim();
    const sort: 'asc' | 'desc' = url.searchParams.get('sort') === 'desc' ? 'desc' : 'asc';
    const filters: GrantFilters = { ...scope, status: statusFilter, alert: alertFilter, keyword: search, sort: 'fain', sortDir: sort };
    const size = defaultPageSize('other');
    const requestedOffset = (parsePage(url.searchParams.get('page')) - 1) * size;
    let related = store.listGrantsPage(filters, { limit: size, offset: requestedOffset });
    const paging = gridPaging(url.searchParams, url.pathname, related.total, size);
    if (paging.win.start !== requestedOffset) {
      related = store.listGrantsPage(filters, { limit: size, offset: paging.win.start });
    }
    // The Alert filter choices: the alerts of every grant of this recipient, read in SQL.
    const alertOptions = distinctSorted(store.listRecipientAlertNames(name, uei));
    // AB#PAM-24, R-80 criterion 4 (rules): each row shows only its grant's own alerts plus the recipient's UEI alert.
    const recipientUeiAlerts = alertOptions.filter((a) => a.startsWith('UEI'));
    const alertsByGrant = new Map<number, string[]>(
      related.rows.map((g) => [g.id, [...store.listActiveAlertNamesOfGrant(g.id).filter((a) => !a.startsWith('UEI')), ...recipientUeiAlerts]])
    );
    const hiddenFields: Record<string, string> = uei === undefined ? { name } : { name, uei };
    // AB#PAM-15, G-RDP-03 / G-RDP-05 (AC3, AC4): the rail's Recipient Alerts are the recipient's active alerts (the same list as the
    // Alert filter choices); Recent Activity is the latest events of the recipient, newest first, with the History tab's event scope.
    const recentActivity = store
      .listRecipientActivity(name, uei)
      .filter((e) => e.recordType === 'grant' || (e.recordType === 'recipient' && uei === undefined && e.recordId === name))
      .slice(0, RECIPIENT_RECENT_ACTIVITY_LIMIT);
    const page = renderToStaticMarkup(
      createElement(
        RecipientDetailFrame,
        { name, uei, active: 'info' },
        createElement(RecipientInformation, {
          summary,
          today: easternToday(),
          grants: related.rows,
          total: related.total,
          paging,
          alertsByGrant,
          statusFilter,
          alertFilter,
          search,
          sort,
          alertOptions,
          railAlerts: alertOptions,
          recentActivity,
          hiddenFields,
          path: url.pathname,
        }),
        addNoteDialogFor(url, name, noteUei)
      )
    );
    return send(200, contactsShell('Recipient Detail', page));
  }

  // AB#PAM-24, R-76 criteria 1-2: the Contacts By Recipient list exported to .xlsx. The file holds every recipient that matches the
  // search and the filters (not only the page shown), in the grid's sort order.
  if (req.method === 'GET' && url.pathname === CONTACTS_BY_RECIPIENT_LIST_EXPORT_PATH) {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    const filters = recipientFiltersFrom(url.searchParams);
    const keyword = (url.searchParams.get('q') ?? '').slice(0, 100);
    const sort = reportSortFrom(url.pathname + url.search, 'recipient', 'asc');
    const recipients = sortRecipientRows(withRecipientUei(
      store,
      store.listRecipients(filters).filter((r) => recipientMatchesKeyword(r, keyword))
    ), sort);
    const maxRows = readExportMaxRows();
    if (recipients.length > maxRows) return send(422, exportTooLargePage(maxRows, CONTACTS_BY_RECIPIENT_PATH));
    recordUserActivity(store.path, 'export', `Contacts By Recipient: ${recipients.length} rows (Excel)`, user.email);
    const table: XlsxCell[][] = [
      ['Recipient', 'Active Grants', ...GRANT_ROLES],
      ...recipients.map((r): XlsxCell[] => [
        textOrDash(recipientDisplayName({ name: r.name, uei: recipientUei(r) })),
        r.activeGrants,
        ...GRANT_ROLES.map((role) => textOrDash(r.people[role].join('; '))),
      ]),
    ];
    sendWorkbook(res, 'Contacts By Recipient', table);
    return;
  }

  // AB#FIX-05, criterion 3 (FR-CON-02): Contacts By Recipient (read-only). The recipients with their active grants and contacts by
  // role; ?recipient_open= opens the Assignments panel of that recipient, grouped by FAIN (not the plain Recipients list).
  // AB#PAM-10, criterion 7 (FR-EXP-01): the Assignments panel of the open recipient exported to .xlsx, with the panel's keyword
  // search (aq). Only that recipient's assignments are read.
  if (req.method === 'GET' && url.pathname === CONTACTS_BY_RECIPIENT_EXPORT_PATH) {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    const openKey = (url.searchParams.get('recipient_open') ?? '').slice(0, 200);
    const open = recipientOfSelection(store, openKey);
    if (!open) return send(404, 'Not found');
    const needle = (url.searchParams.get('aq') ?? '').slice(0, 100).trim().toLowerCase();
    const groups = recipientPanelGroups(store, open);
    const matchingRows = groups.flatMap((grp) =>
      grp.assignments.filter((a) => needle === '' || matchesAssignmentKeyword(a, needle)).map((a) => ({ fain: grp.fain, a }))
    );
    // AB#ST-025, criterion 4 (pam.export.maxRows): a larger result is not exported.
    const maxRows = readExportMaxRows();
    if (matchingRows.length > maxRows) return send(422, exportTooLargePage(maxRows, `${CONTACTS_BY_RECIPIENT_PATH}?recipient_open=${encodeURIComponent(recipientSelectionKey(open))}`));
    // AB#ST-025, criterion 6 (FR-MGT-05): the export is recorded as a user activity event.
    recordUserActivity(store.path, 'export', `Contacts By Recipient assignments: ${matchingRows.length} rows (Excel)`, user.email);
    const table: XlsxCell[][] = [
      ['FAIN', 'Name', 'Phone', 'Email', 'Role', 'Start Date', 'End Date'],
      ...matchingRows.map(({ fain, a }): XlsxCell[] => [
        textOrDash(fain),
        textOrDash(a.name),
        textOrDash(a.phone),
        textOrDash(a.email),
        textOrDash(assignmentRoleLabel(a.role)),
        dateOrText(a.startDate),
        dateOrText(a.endDate),
      ]),
    ];
    sendWorkbook(res, 'Assignments', table);
    return;
  }

  if (req.method === 'GET' && url.pathname === CONTACTS_BY_RECIPIENT_PATH) {
    const filters = recipientFiltersFrom(url.searchParams);
    // AB#PAM-10, criterion 9 (FR-GRID-01): the keyword search narrows the recipients (name, FAIN and contact names).
    const keyword = (url.searchParams.get('q') ?? '').slice(0, 100);
    // AB#PAM-10, criterion 11: a nameless recipient's label needs its UEI, read from one of its grants (the grant record holds it).
    const sort = reportSortFrom(url.pathname + url.search, 'recipient', 'asc');
    const recipients = sortRecipientRows(withRecipientUei(
      store,
      store.listRecipients(filters).filter((r) => recipientMatchesKeyword(r, keyword))
    ), sort);
    // AB#ST-013, FR-GRID-03: the recipients grid pages 20 rows at a time by default.
    const paging = gridPaging(url.searchParams, url.pathname, recipients.length, defaultPageSize('other'));
    // AB#PAM-10, round 4 (criteria 5, 11): the open recipient is read by its row key (name, or UEI when nameless); a key that is
    // not on record opens no panel.
    const open = recipientOfSelection(store, (url.searchParams.get('recipient_open') ?? '').slice(0, 200));
    const shownRecipients = recipients.slice(paging.win.start, paging.win.end);
    const page = renderToStaticMarkup(
      createElement(ContactsByRecipient, {
        recipients,
        filters,
        options: recipientFilterOptions(store, filters),
        expanded: url.searchParams.getAll('expand'),
        selected: open ? recipientSelectionKey(open) : undefined,
        assignmentsByFain: open ? recipientPanelGroups(store, open) : [],
        // AB#ST-030, criterion 1 / AB#PAM-10, round 4 (performance): the email and phone of the staff names of the rows shown only.
        assignmentsByGrant: assignmentsOfGrants(store, shownRecipients.flatMap((r) => r.grants.map((g) => g.id))),
        paging,
        path: CONTACTS_BY_RECIPIENT_PATH,
        keyword,
        sort,
        // AB#PAM-10, criterion 7: the Assignments panel's keyword search (aq) is applied to the open recipient's assignments.
        assignmentKeyword: (url.searchParams.get('aq') ?? '').slice(0, 100),
      })
    );
    return send(200, contactsShell('Contacts', page));
  }

  return NEXT;
}
