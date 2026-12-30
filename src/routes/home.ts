import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { dateOrText, readExportMaxRows } from '../xlsxExport';
import type { XlsxCell } from '../xlsxExport';
import { MY_PAM_ACTIVITY_LIMIT, recordUserActivity } from '../userActivity';
import { readMyPamActivity } from '../myPamActivity';
import { homeShell } from '../layout';
import { HOME_SCRIPT, HomePage, sortOldestFirst } from '../Home';
import type { HomeFilters, HomeSortKey } from '../Home';
import { LOAD_MORE_STEP, clampLoadMoreShown, parseLoadMoreShown } from '../Pager';
import { paymentRequestAlertList } from '../paymentRequestAlerts';
import { currentGroups, currentUser } from './access';
import { NEXT, RouteContext, exportTooLargePage, readBody, sendWorkbook } from './context';
import { isoDateParam, linkedFilterChoices, noteTagChoices, reportFilterLists } from './grantHelpers';

export async function homeRoutes({ req, res, url, send, store }: RouteContext): Promise<unknown> {
  // Home page (AB#ST-028, NFR-USE-06: report wording): grants are limited to those assigned to the signed-in user; payment requests to those whose owner
  // email is theirs (AB#ST-029, criterion 1, PERM-26). Other pages are not limited.
  if (req.method === 'GET' && (url.pathname === '/home' || url.pathname === '/home/export')) {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    const q = (k: string) => (url.searchParams.get(k) ?? '').slice(0, 100);
    // AB#PAM-14, G-HOME-18 (AC6, AC8): a list filter reads every value sent under its name (values combine with OR).
    const list = (k: string): string[] => url.searchParams.getAll(k).map((v) => v.slice(0, 100)).filter((v) => v !== '').slice(0, 100);
    const filters: HomeFilters = {
      q: q('q'), portfolio: list('portfolio'), region: list('region'), grantProgram: list('grantProgram'),
      programOffice: list('programOffice'), recipient: list('recipient'), gmo: list('gmo'),
      // AB#PAM-15, G-HOME-30 (AC2, AC3): the Budget and Project Period End Date filters are date ranges (yyyy-mm-dd; a bad date is left out).
      budgetEndFrom: isoDateParam(url.searchParams.get('budgetEndFrom')), budgetEndTo: isoDateParam(url.searchParams.get('budgetEndTo')),
      projectEndFrom: isoDateParam(url.searchParams.get('projectEndFrom')), projectEndTo: isoDateParam(url.searchParams.get('projectEndTo')),
      noteTag: list('noteTag'), alert: list('alert'),
    };
    const [col, d] = q('order').split(':');
    const keys: HomeSortKey[] = ['fain', 'alerts', 'recipient', 'portfolio', 'grantProgram', 'programOffice', 'gmo', 'budgetPeriodEnd', 'projectPeriodEnd'];
    // AB#ST-005, AC1 (FR-HOME-05): the default sort of My Assigned Grants is FAIN.
    // AB#PAM-14, U-06.4 (AC2, G-HOME-32): the default sort of My Assigned Grants is Project Period End Date, descending.
    const hasOrder = (keys as string[]).includes(col);
    const sort: HomeSortKey = hasOrder ? (col as HomeSortKey) : 'projectPeriodEnd';
    const dir = hasOrder ? (d === 'desc' ? 'desc' : 'asc') : 'desc';
    const all = store.listAssignedGrants(user.email);
    // AB#ST-002, criterion 2 (FR-HOME-02): My Assigned Payment Requests is for the payment approval group (FEATURE_MPA) only.
    const inPaymentGroup = currentGroups(req).has('FEATURE_MPA');
    // PERM-01: only FEATURE_MPA members receive payment-request data.
    const paymentRequests = inPaymentGroup ? store.listAssignedPaymentRequests(user.email) : [];
    // AB#ST-004, criterion 3 (FR-HOME-04): a Payment Requests sub-count filters the grants that have that payment request
    // alert (PmtReq tag) on their FAIN, so the grid filter also matches those tags by FAIN.
    const prTagsByFain = new Map<string, Set<string>>();
    for (const r of paymentRequests) {
      const tags = prTagsByFain.get(r.fain) ?? new Set<string>();
      for (const t of paymentRequestAlertList(r)) tags.add(t);
      prTagsByFain.set(r.fain, tags);
    }
    // AB#PAM-15, G-HOME-26 (AC1): the GMM/MGM column and filter show the grant's GrantSolutions module (gsModule).
    const sortValue = (g: (typeof all)[number]): string => (sort === 'alerts' ? g.alerts.join(', ') : sort === 'gmo' ? g.gsModule : g[sort]);
    const kw = filters.q.toLowerCase();
    // AB#ST-005, AC3 (FR-HOME-05): the keyword search matches FAIN, Recipient and Grant Program.
    // AB#PAM-14, G-HOME-18 (AC8): inside one filter a grant matches any picked value (OR); the filters must all match (AND).
    // An empty filter (no values picked) does not filter.
    const oneOf = (picked: string[], value: string): boolean => picked.length === 0 || picked.includes(value);
    // AB#PAM-15, G-HOME-30 (AC2, AC3): a grant matches when its end date is between FROM and TO, both ends inclusive; either side
    // may be empty. ISO yyyy-mm-dd dates compare as text. A grant with no end date matches only when no bound is set.
    const inDateRange = (date: string, from: string, to: string): boolean =>
      (from === '' && to === '') || (date !== '' && (from === '' || date >= from) && (to === '' || date <= to));
    const grants = all
      .filter((g) =>
        (kw === '' || [g.fain, g.recipient, g.grantProgram].some((v) => v.toLowerCase().includes(kw))) &&
        oneOf(filters.portfolio, g.portfolio) &&
        oneOf(filters.region, g.region) &&
        oneOf(filters.grantProgram, g.grantProgram) &&
        oneOf(filters.programOffice, g.programOffice) &&
        oneOf(filters.recipient, g.recipient) &&
        // AB#PAM-15, G-HOME-26 (AC1): the GMM/MGM filter matches the grant's GS module, not its GMO name.
        oneOf(filters.gmo, g.gsModule) &&
        inDateRange(g.budgetPeriodEnd, filters.budgetEndFrom, filters.budgetEndTo) &&
        inDateRange(g.projectPeriodEnd, filters.projectEndFrom, filters.projectEndTo) &&
        (filters.noteTag.length === 0 || filters.noteTag.some((t) => g.noteTags.includes(t))) &&
        (filters.alert.length === 0 || filters.alert.some((a) => g.alerts.includes(a) || (prTagsByFain.get(g.fain)?.has(a) ?? false))))
      // Each column sorts by the value it displays (dates are ISO yyyy-mm-dd); FAIN breaks ties.
      .sort((a, b) => (sortValue(a).localeCompare(sortValue(b)) || a.fain.localeCompare(b.fain)) * (dir === 'desc' ? -1 : 1));
    if (url.pathname === '/home/export') {
      // AB#ST-025, criterion 4 (pam.export.maxRows): a result over the limit is not exported; the user is asked to narrow it.
      const maxRows = readExportMaxRows();
      if (grants.length > maxRows) return send(422, exportTooLargePage(maxRows, '/home'));
      // AB#ST-025, criterion 6 (FR-MGT-05): every export is recorded as a user activity event.
      recordUserActivity(store.path, 'export', `Home: ${grants.length} assigned grants (Excel)`, user.email);
      // AB#ST-025, criteria 1-2: the columns of the grid, with the budget and project end dates as dates.
      const table: XlsxCell[][] = [
        ['FAIN', 'Alerts', 'Recipient', 'Grant Program', 'Program Office', 'GMM/MGM', 'Budget Period End Date', 'Project Period End Date'],
        ...grants.map((g) => [
          g.fain,
          g.alerts.join('; '),
          g.recipient,
          g.grantProgram,
          g.programOffice,
          g.gsModule,
          dateOrText(g.budgetPeriodEnd),
          dateOrText(g.projectPeriodEnd),
        ]),
      ];
      sendWorkbook(res, 'My Assigned Grants', table);
      return;
    }
    // AB#ST-017, criteria 1-2 (NFR-PRF-05): the server returns only the requested page of each Load More list, capped at the
    // list's total and at 500 rows; the exact totals are passed beside it.
    const grantPageLimit = clampLoadMoreShown(parseLoadMoreShown(url.searchParams.get('grantLimit'), LOAD_MORE_STEP), grants.length);
    const prPageLimit = clampLoadMoreShown(parseLoadMoreShown(url.searchParams.get('prLimit'), 3), paymentRequests.length);
    // AB#PAM-15, G-HOME-20 / G-HOME-27 (AC2, AC3): the full value lists of the filters (the reference lists and the note tags),
    // so every list shows its values even when the user has no grants.
    // AB#R-92, criteria 1-4 (AC1-AC4): each list is limited by the values picked in the other filters, read once for the user's
    // assigned grants (linkedFilterChoices). Nothing picked gives the full lists. Home's GMM/MGM filter is the grant's gsModule.
    // The status is not a Home filter, so no status restricts the grants read (an empty selection).
    const lists = reportFilterLists(store);
    const linked = linkedFilterChoices(
      store,
      { ...lists, noteTag: noteTagChoices(store.listNoteTags()) },
      {
        portfolio: filters.portfolio, region: filters.region, grantProgram: filters.grantProgram, programOffice: filters.programOffice,
        recipient: filters.recipient, gsModule: filters.gmo, noteTag: filters.noteTag, alert: filters.alert, status: [],
      },
      all.map((g) => g.id),
      // AB#R-92, criterion 1 (AC1): the Alert choices include the payment request alert tags, as the alert filter above does.
      new Map(all.map((g) => [g.id, [...(prTagsByFain.get(g.fain) ?? [])]] as [number, string[]])),
    );
    const page = renderToStaticMarkup(
      createElement(HomePage, {
        assignedCount: all.length,
        filterLists: {
          portfolio: linked.portfolio, region: linked.region, gmo: linked.gsModule, grantProgram: linked.grantProgram,
          programOffice: linked.programOffice, alert: linked.alert, noteTag: linked.noteTag,
        },
        showPaymentRequests: inPaymentGroup,
        paymentRequests,
        paymentRequestRows: sortOldestFirst(paymentRequests).slice(0, prPageLimit),
        noted: /^\d{1,6}$/.test(url.searchParams.get('noted') ?? '') ? Number(url.searchParams.get('noted')) : undefined,
        noteError: url.searchParams.get('noteError') === '1' ? 'Select at least one grant and enter a note of up to 2000 characters.' : undefined,
        allGrants: all, grants: grants.slice(0, grantPageLimit), grantTotal: grants.length, filters, sort, dir, showNav: false, // homeShell already renders the top nav
        // AB#ST-013, AC4: My Assigned Grants shows one step of rows at first; Load More asks for more (up to 500).
        grantLimit: grantPageLimit,
        // AB#ST-013, AC4: the payment requests panel shows 3 rows at first; Load More asks for more (up to 500).
        paymentRequestLimit: prPageLimit,
        // AB#ST-007, criterion 1 (FR-HOME-07): the user's own recent PAM actions, newest first, with links to their records.
        // Payment request decisions are included only for FEATURE_MPA members (PERM-01).
        myActivity: readMyPamActivity(store.path, user, MY_PAM_ACTIVITY_LIMIT, inPaymentGroup),
        // AB#PAM-14, U-06.1 (AC6, G-HOME-12): the Save Filters As… dialog (?saveFilter=1) and the result of its save.
        saveOpen: url.searchParams.get('saveFilter') === '1',
        saveState: url.searchParams.get('saved') === '1' ? 'saved'
          : url.searchParams.get('saveError') === 'duplicate' ? 'duplicate'
            : url.searchParams.get('saveError') === '1' ? 'saveError' : undefined,
      })
    );
    return send(200, homeShell('Home', page, `<script>${HOME_SCRIPT}</script>`));
  }

  // Add PAM Note to Selected Grants; only grants assigned to the user are noted.
  if (req.method === 'POST' && url.pathname === '/home/note') {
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
    const note = (body.get('note') ?? '').trim();
    const tag = (body.get('tag') ?? '').trim();
    const ids = body.getAll('sel').map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 500);
    if (note === '' || note.length > 2000 || tag.length > 50 || ids.length === 0) {
      return send(303, '', { Location: '/home?noteError=1' });
    }
    const n = store.addPamNote(user.email, ids, note, tag);
    return send(303, '', { Location: `/home?noted=${n}` });
  }

  return NEXT;
}
