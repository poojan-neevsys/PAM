import http from 'node:http';
import { createElement } from 'react';
import { savedFilterQuery } from '../ContactsByGrant';
import type { GrantContactsView, GrantViewRenderers } from '../ContactsByGrant';
import { GrantMetricTiles } from '../GrantMetricTilesView';
import { GRANT_GRID_ID, gridColumnKeysFor, pickerChecked } from '../gridColumns';
import { ContactStore, GRANT_STATUS_DEFAULTS, GRANT_STATUS_OPTIONS, filterValues } from '../contactStore';
import { isGrantSortKey } from '../stores/grants';
import type { GrantFilterRow } from '../stores/grants';
import type { GrantRole } from '../stores/assignmentModel';
import { linkedFilterOptions } from '../linkedFilters';
import type { LinkedPick, LinkedRowValue } from '../linkedFilters';
import { PAYMENT_REQUEST_ALERT_AREA, REFERENCE_LIST, readReferenceLists, readReferencePairs } from '../configTables';
import type { Assignment, GrantActivityEntry, GrantFilters, GrantRow, GroupRecordKind } from '../contactStore';
import { GRANT_ACTIVITY_LIMIT, GrantDetailRightRail, GrantSummaryCard, RAIL_HISTORY_PAGE_SIZE } from '../GrantDetailRightRail';
import type { GrantRailData, RailActivityView } from '../GrantDetailRightRail';
import { GrantHistoryCard } from '../GrantHistory';
import { parseFinancialFilter } from '../financialSummary';
import type { FinancialFilter } from '../financialSummary';
import { FinancialSummary } from '../FinancialSummaryView';
import { ObligationPeriodChart } from '../ObligationPeriodChart';
import { paymentRequestDetailHref } from '../RecordLinks';
import { AlertBadges } from '../PaymentRequestsQueue';
import { defaultPageSize, gridPaging, pageWindow, parsePage, parsePageSize } from '../Pager';
import { PaymentRequestAlertCards } from '../PaymentRequestDetail';
import type { PaymentRequestAlertCardItem } from '../PaymentRequestDetail';
import { currentUser } from './access';
import { multiParam } from './context';
import { ALERT_TYPE_CATALOGUE, CALCULATED_ALERT_TYPES } from '../alertCatalogue';
import { naturalCompare } from '../gridControls';

// AB#PAM-11, criterion 7 (AC7): a date-range bound as yyyy-mm-dd, or '' when the parameter is missing or not a real calendar date
// (the shape alone is not enough: 2026-02-30 is refused).
export function isoDateParam(v: string | null): string {
  const s = (v ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s ? s : '';
}

// AB#ST-012, criteria 1-4: the Filters of the Grants pages. Values inside one filter combine with OR, different filters
// with AND (applied in the store). Grants Status starts with the page defaults until a status parameter is sent (the
// Filters form always sends one), so the defaults come back only on a fresh open or Clear Filters.
export function grantFiltersFrom(p: URLSearchParams): { filters: GrantFilters; keyword: string } {
  // AB#ST-010, AC3 (FR-GRT-03): a status parameter with values but no recognised status keeps the default statuses (Closed
  // stays hidden); an explicit empty status parameter (status=) keeps the empty selection, as before.
  const statusValues = p.has('status') ? multiParam(p, 'status') : [];
  const validStatus = statusValues.filter((v) => GRANT_STATUS_OPTIONS.includes(v));
  const status = !p.has('status')
    ? [...GRANT_STATUS_DEFAULTS]
    : statusValues.length > 0 && validStatus.length === 0
      ? [...GRANT_STATUS_DEFAULTS]
      : validStatus;
  const sort = p.get('sort') ?? '';
  return {
    keyword: (p.get('q') ?? '').slice(0, 100),
    filters: {
      // The grid's sort (sort=<column>, dir=asc or desc), kept by every link of the grid (see queryFor).
      ...(isGrantSortKey(sort) ? { sort, sortDir: p.get('dir') === 'desc' ? 'desc' as const : 'asc' as const } : {}),
      portfolio: multiParam(p, 'portfolio'),
      region: multiParam(p, 'region'),
      grantProgram: multiParam(p, 'grantProgram'),
      programOffice: multiParam(p, 'programOffice'),
      // AB#ST-010, AC5 (FR-GRT-03): Recipient, GMM/MGM and Alert filters.
      recipient: multiParam(p, 'recipient'),
      gsModule: multiParam(p, 'gsModule'),
      alert: multiParam(p, 'alert'),
      noteTag: multiParam(p, 'noteTag'),
      taskStatus: multiParam(p, 'taskStatus'),
      // AB#PAM-11, criterion 7 (AC7): Project End Date is a date range (yyyy-mm-dd; a value that is not a date is left out).
      projectEndFrom: isoDateParam(p.get('projectEndFrom')),
      projectEndTo: isoDateParam(p.get('projectEndTo')),
      status,
      gms: multiParam(p, 'gms'),
      gmo: multiParam(p, 'gmo'),
      po: multiParam(p, 'po'),
      pao: multiParam(p, 'pao'),
      ao: multiParam(p, 'ao'),
      pipd: multiParam(p, 'pipd'),
    },
  };
}

// AB#ST-004, criterion 1 (BR-ALR-02) / AB#ST-010, AC1: the active alerts of each grant, by grant id (the Alerts column).
// The scope limits the read to the given alert names or grants.
export function grantAlertsByGrant(store: ContactStore, scope?: { names?: readonly string[]; grantIds?: number[] }): Map<number, string[]> {
  const byGrant = new Map<number, string[]>();
  for (const a of store.listActiveGrantAlerts(scope)) {
    const list = byGrant.get(a.grantId) ?? [];
    if (!list.includes(a.alert)) list.push(a.alert);
    byGrant.set(a.grantId, list);
  }
  return byGrant;
}

// AB#PAM-11, criterion 3 (N-02, FR-FLT-04): the choices of Program Office and Grant Program left by the picked Region and Program
// Office. A picked Region limits Program Office and Grant Program to the values linked to that region (by the grants, see
// store.listGrantFilterLinks); a picked Program Office limits Grant Program to the programs linked to it (by the grant-program-office
// reference pairs, and by the grants). Nothing picked offers every reference value. A value with no link at all is never narrowed
// out, so a program an admin added (no office recorded) stays in every grant program filter (AB#PAM-11, criterion 5, AC5).
export function linkedGrantOptions(
  lists: { programOffice: string[]; grantProgram: string[] },
  links: { region: string; programOffice: string; grantProgram: string }[],
  picked: { region: string[]; programOffice: string[] },
  programOfficePairs: { key: string; value: string }[] = []
): { programOffice: string[]; grantProgram: string[] } {
  const addTo = (m: Map<string, Set<string>>, key: string, value: string) => {
    if (key === '') return;
    const set = m.get(key) ?? new Set<string>();
    set.add(value);
    m.set(key, set);
  };
  const officeRegions = new Map<string, Set<string>>();
  const programRegions = new Map<string, Set<string>>();
  const programOffices = new Map<string, Set<string>>();
  for (const l of links) {
    addTo(officeRegions, l.programOffice, l.region);
    addTo(programRegions, l.grantProgram, l.region);
    addTo(programOffices, l.grantProgram, l.programOffice);
  }
  for (const p of programOfficePairs) addTo(programOffices, p.key.trim(), p.value.trim());
  // True when the value is kept: nothing is picked, or one of its links is picked. A value with no link at all is kept only
  // when the caller says so (a grant program with no link is one an admin added, AB#PAM-11 criterion 5).
  const fits = (known: Map<string, Set<string>>, name: string, wanted: string[]): boolean => {
    if (wanted.length === 0) return true;
    const linkedTo = known.get(name);
    return linkedTo !== undefined && [...linkedTo].some((v) => wanted.includes(v));
  };
  const unlinkedProgram = (p: string) => !programRegions.has(p) && !programOffices.has(p);
  return {
    programOffice: lists.programOffice.filter((o) => fits(officeRegions, o, picked.region)),
    grantProgram: lists.grantProgram.filter(
      (p) =>
        unlinkedProgram(p) ||
        (fits(programRegions, p, picked.region) && fits(programOffices, p, picked.programOffice))
    ),
  };
}

// AB#PAM-11, criteria 1-2, 4 (N-02, AC1, AC2, AC4): the choices of each Grants filter. Portfolio, Region, Grant Program, Program
// Office, GMM/MGM and Alert come from the reference lists (pam_config_item), so they show even when the grid is empty; the Alert
// list is every alert type (AC4). Program Office and Grant Program are narrowed by the picked Region and Program Office (AC3).
export function grantFilterOptions(store: ContactStore, filters: GrantFilters = {}): Record<string, string[]> {
  return grantFilterChoices(store, filters).options;
}

// AB#PAM-11, criterion 6 (AC6, FR-FLT-04): the grantor staff of each people role, as the filter's values (the name) and labels
// ("Name (email)"). Read in SQL (store.listGrantPeople), so the list does not depend on the grid rows.
export const PEOPLE_FILTER_ROLES: Record<string, string> = { gms: 'GMS', gmo: 'GMO', po: 'PO', pao: 'PAO', ao: 'AO', pipd: 'PI/PD' };

export function peopleChoices(store: ContactStore): { options: Record<string, string[]>; labels: Record<string, Record<string, string>> } {
  const options: Record<string, string[]> = {};
  const labels: Record<string, Record<string, string>> = {};
  for (const [filter, role] of Object.entries(PEOPLE_FILTER_ROLES)) {
    // One entry per name and email (same-name staff stay apart). The value is the "Name (email)" label; the grant and queue
    // filters match the name in it (peopleFilterName). A person with no email is listed by name.
    const seen = new Map<string, string>();
    for (const p of store.listGrantPeople(role)) {
      const label = p.email !== '' ? `${p.name} (${p.email})` : p.name;
      seen.set(label, label);
    }
    options[filter] = [...seen.keys()];
    labels[filter] = Object.fromEntries(seen);
  }
  return { options, labels };
}

// G-GRT-20: the NOTE TAG values the Appian screenshot shows (it is cut after the eleventh; the rest are not documented).
export const NOTE_TAGS = [
  'Amendment', 'Carryover', 'Closeout', 'Contact', 'Do Not Pay', 'FFR', 'New Grant - Establishment', 'Other', 'Payment',
  'Payment Restriction', 'Payment Restriction Lifted',
];

// AB#PAM-15, G-HOME-27 (AC3): the NOTE TAG choices of Home: the documented values plus every tag stored on a grant, in title case
// (a stored tag matching a documented value, ignoring case, keeps the documented spelling, e.g. FFR). Sorted alphabetically.
export function noteTagChoices(stored: string[]): string[] {
  const byKey = new Map<string, string>();
  for (const t of NOTE_TAGS) byKey.set(t.toLowerCase(), t);
  for (const raw of stored) {
    const key = raw.trim().toLowerCase();
    if (key === '' || byKey.has(key)) continue;
    const title = raw.trim().split(/\s+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
    byKey.set(key, title);
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b));
}
// docs/reference/lov/task-status.csv.
const TASK_STATUSES = ['To-Do', 'In-Progress', 'Complete', 'Canceled'];

// The reference lists the filters read, as the values stored on the grants. A portfolio or program office row can hold the stored
// name as its key and "OHS - HEAD START" as its value: the key is the filter value (GridFilterSelect shows the full label).
// Regions are in number order. A list with no rows in the database falls back to its documented values.
function filterLists(store: ContactStore) {
  const lists = readReferenceLists(store.path, [
    REFERENCE_LIST.region, REFERENCE_LIST.grantProgram, REFERENCE_LIST.gsModule, REFERENCE_LIST.alertType, REFERENCE_LIST.grantStatus,
  ]);
  const storedNames = (list: string) =>
    readReferencePairs(store.path, list).map((p) => (p.value.endsWith(` - ${p.key}`) ? p.key : p.value));
  const orDefault = (list: string, values: readonly string[]) => (lists[list].length > 0 ? lists[list] : [...values]);
  return {
    region: lists[REFERENCE_LIST.region].sort(naturalCompare),
    grantProgram: lists[REFERENCE_LIST.grantProgram],
    programOffice: storedNames(REFERENCE_LIST.programOffice),
    portfolio: storedNames(REFERENCE_LIST.portfolio),
    gsModule: orDefault(REFERENCE_LIST.gsModule, ['GMM', 'MGM']),
    alert: orDefault(REFERENCE_LIST.alertType, [...ALERT_TYPE_CATALOGUE, ...CALCULATED_ALERT_TYPES].map((t) => t.name)),
    status: orDefault(REFERENCE_LIST.grantStatus, GRANT_STATUS_OPTIONS),
  };
}

// AB#R-92, criteria 1-4 (N-02, AC1-AC4): the filters that list values and are limited by the other picked filters: every list
// filter of the Grants and Home pages (Task Status has no grant data, so it does not limit the others).
export const LINKED_FILTER_KEYS = [
  'region', 'programOffice', 'grantProgram', 'portfolio', 'gsModule', 'alert', 'status', 'recipient', 'noteTag',
  'gms', 'gmo', 'po', 'pao', 'ao', 'pipd',
] as const;
export type LinkedFilterKey = (typeof LINKED_FILTER_KEYS)[number];

// AB#R-92, criteria 1-4 (AC1-AC4): the choices of every list filter, limited by the picked values of the other filters through the
// shared helper (linkedFilterOptions). The grants are read once (store.listGrantFilterRows), and only the columns the filters need.
// A filter's own picks do not limit its own list, and a picked value stays in its list. With nothing picked the base lists come back.
// Status: the page's default statuses are not a pick; without a picked status, only the grants of the default statuses are read
// (as the grid shows them). A status picked by the user limits the others like any other filter.
// scope: the grants read (undefined: every grant; Home passes the user's assigned grants).
export function linkedFilterChoices(
  store: ContactStore,
  base: Record<string, string[]>,
  filters: GrantFilters = {},
  scope?: number[],
  // AB#R-92, criterion 1 (AC1): extra alert values per grant id (e.g. the payment request alert tags Home's alert filter also matches).
  extraAlerts?: Map<number, string[]>,
): Record<LinkedFilterKey, string[]> {
  const statusValues = filterValues(filters.status);
  const statusIsDefault =
    statusValues.length === GRANT_STATUS_DEFAULTS.length && GRANT_STATUS_DEFAULTS.every((s) => statusValues.includes(s));
  const statusPicked = statusValues.length > 0 && !statusIsDefault;
  // The default statuses (or none sent: the page default) limit the grants read; an explicit empty selection applies no restriction.
  const defaultStatuses = filters.status === undefined || statusIsDefault;
  const defaultLower = GRANT_STATUS_DEFAULTS.map((s) => s.toLowerCase());
  const rows = store
    .listGrantFilterRows(scope)
    .filter((r) => !defaultStatuses || defaultLower.includes(r.status.toLowerCase()));
  const alertsByGrant = grantAlertsByGrant(store, scope === undefined ? undefined : { grantIds: scope });
  // AB#R-92, criterion 3 (AC3): the Recipient choices come from the same grant rows (no second read of the grants).
  const recipientBase = base.recipient ?? [
    ...new Set(rows.flatMap((r) => ([] as string[]).concat(r.recipient)).filter((v) => v !== '')),
  ].sort((a, b) => a.localeCompare(b));
  const picked = {} as Record<LinkedFilterKey, LinkedPick>;
  for (const key of LINKED_FILTER_KEYS) {
    picked[key] = key === 'status' ? (statusPicked ? statusValues : []) : filterValues(filters[key]);
  }
  const readValue = (row: GrantFilterRow, key: LinkedFilterKey): LinkedRowValue => {
    if (key in PEOPLE_FILTER_ROLES) return row.people[PEOPLE_FILTER_ROLES[key] as GrantRole];
    switch (key) {
      case 'region': return row.region;
      case 'programOffice': return row.programOffice;
      case 'grantProgram': return row.grantProgram;
      case 'portfolio': return row.portfolio;
      case 'gsModule': return row.gsModule;
      case 'status': return row.status;
      case 'recipient': return row.recipient;
      case 'noteTag': return row.noteTags;
      case 'alert': return [...(alertsByGrant.get(row.id) ?? []), ...(extraAlerts?.get(row.id) ?? [])];
      default: return '';
    }
  };
  return linkedFilterOptions(rows, picked, readValue, undefined, {
    ...base,
    recipient: recipientBase,
  } as Partial<Record<LinkedFilterKey, string[]>>);
}

// The choices and labels of the Grants filter form (see grantFilterOptions and peopleChoices).
export function grantFilterChoices(
  store: ContactStore,
  filters: GrantFilters = {}
): { options: Record<string, string[]>; labels: Record<string, Record<string, string>> } {
  const lists = filterLists(store);
  const people = peopleChoices(store);
  // AB#PAM-11, criterion 2 (AC2): the Grants Status choices come from the reference list too (grant-status).
  const base: Record<string, string[]> = {
    ...lists,
    noteTag: NOTE_TAGS,
    ...people.options,
  };
  return {
    options: {
      ...linkedFilterChoices(store, base, filters),
      taskStatus: TASK_STATUSES,
    },
    // AB#PAM-11, criterion 7 (AC7): the stored status value "Reopened" is shown as "Re-opened" (the value sent is unchanged).
    labels: { ...people.labels, status: { Reopened: 'Re-opened' } },
  };
}

// AB#PAM-11, criteria 2-4 (N-02, AC2-AC4): the choices of the Payment Requests Queue filters that come from the reference lists.
// The Alert choices are the payment request alerts only (alert area "Payment Request"); Region and Program Office narrow the
// Program Office and Grant Program choices as on the Grants pages.
// AB#PAM-11, criteria 2, 4 (AC2, AC4): the choices of the report and grid filters that come from the reference lists (one read).
// Every alert type is listed (not one report's own alerts), so Grants and the reports share the same Alert choices.
export function reportFilterLists(store: ContactStore): Record<'region' | 'grantProgram' | 'programOffice' | 'portfolio' | 'gsModule' | 'alert', string[]> {
  return filterLists(store);
}

export function queueFilterOptions(
  store: ContactStore,
  picked: { region: string[]; programOffice: string[] }
): {
  portfolio: string[]; region: string[]; grantProgram: string[]; programOffice: string[]; gsModule: string[]; alert: string[];
  // AB#PAM-11, criterion 6 (AC6): the GMS and GMO choices (names) and their "Name (email)" labels.
  gms: string[]; gmo: string[]; peopleLabels: Record<string, Record<string, string>>;
} {
  const people = peopleChoices(store);
  const lists = filterLists(store);
  const paymentAlerts = new Set(
    readReferencePairs(store.path, REFERENCE_LIST.alertTypeArea).filter((a) => a.value === PAYMENT_REQUEST_ALERT_AREA).map((a) => a.key)
  );
  const linked = linkedGrantOptions(
    lists,
    store.listGrantFilterLinks(),
    picked,
    readReferencePairs(store.path, REFERENCE_LIST.grantProgramOffice)
  );
  return {
    portfolio: lists.portfolio,
    region: lists.region,
    ...linked,
    gsModule: lists.gsModule,
    // Without the alert areas in the reference data, a payment request alert is known by its "PmtReq" name.
    alert: lists.alert.filter((a) => (paymentAlerts.size > 0 ? paymentAlerts.has(a) : a.startsWith('PmtReq '))),
    gms: people.options.gms,
    gmo: people.options.gmo,
    peopleLabels: people.labels,
  };
}

// AB#ST-015, criterion 1 (FR-GDP-04, BR-MPA-70): the payment request alert cards of a grant. One card per request on the grant
// that is undecided and Pending, Due Soon or Overdue (its time tag; decided requests carry no tag). The card's Request ID links
// to the Payment Request Detail (FEATURE_MPA only; the detail route refuses other users). Cards are shown to ALL_USERS.
// AB#PAM-10, round 3 (performance): the cards are read in SQL for this grant only (listGrantPaymentRequestAlertCards scopes the
// requests to the grant's document numbers); the whole payment request queue is not loaded for a Grant Detail page.
export function paymentRequestAlertCardsFor(store: ContactStore, grantId: number): PaymentRequestAlertCardItem[] {
  return store.listGrantPaymentRequestAlertCards(grantId, new Date()).map((r) => ({
    alert: r.tag,
    requestId: r.requestNumber,
    href: paymentRequestDetailHref(r.id),
  }));
}

// AB#ST-015, AC2/AC3 (FR-GRID-05): the grid props for the signed-in user: the saved columns of this grid (the defaults when
// none is saved), the Portfolio values, and the open column checklist (?columns=edit, with ?pick= and ?colsError=1).
// gridId is the grid's PAM_USER_GRID_PREFERENCE id (GRANT_GRID_ID for the Grants grid).
export function gridColumnProps(store: ContactStore, req: http.IncomingMessage, url: URL, gridId: string = GRANT_GRID_ID) {
  const user = currentUser(req);
  const current = gridColumnKeysFor(user ? store.getGridColumns(user.email, gridId) : null);
  const open = url.searchParams.get('columns') === 'edit';
  return {
    columns: current,
    portfolios: store.grantPortfolios(),
    columnPicker: open
      ? { checked: pickerChecked(url.searchParams.get('pick'), current), error: url.searchParams.get('colsError') === '1' }
      : undefined,
  };
}

// AB#ST-020, FR-FLT-02 (criterion 1, PERM: own filter only): the saved filters of the signed-in user; none without a user.
export function savedFiltersFor(store: ContactStore, req: http.IncomingMessage) {
  const user = currentUser(req);
  return user ? store.listSavedFilters(user.email) : [];
}

// AB#ST-017, criterion 7 (FR-FLT-05): the grid preference id of the Financial Summary's saved choice (Active or All), kept per user.
export const FINANCIAL_SUMMARY_GRID_ID = 'grant-financial-summary';

// AB#ST-017, criterion 7: the Financial Summary choice the signed-in user saved; Active when none is saved.
export function savedFinancialFilterFor(store: ContactStore, req: http.IncomingMessage): FinancialFilter {
  const user = currentUser(req);
  if (!user) return 'active';
  const saved = store.getGridColumns(user.email, FINANCIAL_SUMMARY_GRID_ID);
  return parseFinancialFilter(saved?.[0]);
}

// AB#ST-021, criterion 1 (FR-FLT-03): opening a Grants page (a request with no query) applies the signed-in user's default
// saved filter. Returns the location of the same page with the filter applied, or undefined when there is nothing to apply.
// Pages that already carry a query (filters, paging, a selected grant) are shown as requested. The Clear Filters link
// (clear=1) is an explicit reset: it bypasses the default so the saved filter is really cleared.
export function defaultSavedFilterLocation(store: ContactStore, req: http.IncomingMessage, url: URL): string | undefined {
  if (url.search !== '' || url.searchParams.has('clear')) return undefined;
  const user = currentUser(req);
  if (!user) return undefined;
  const defaultFilter = store.defaultSavedFilter(user.email);
  if (defaultFilter === undefined) return undefined;
  return `${url.pathname}${savedFilterQuery(defaultFilter.filters)}`;
}

// AB#ST-010, FR-GEN-09 / AB#ST-025, criterion 1: the record pages whose Related Grants can be exported (page path -> record kind).
export const RECORD_KINDS = new Map<string, GroupRecordKind>([
  ['grant-programs', 'grantProgram'],
  ['program-offices', 'programOffice'],
  ['portfolios', 'portfolio'],
]);

// AB#PAM-10, round 4 (performance): the assignments of the grants on the page shown, by grant id (not the whole assignment table).
export function assignmentsOfGrants(store: ContactStore, grantIds: number[]): Map<number, Assignment[]> {
  return new Map(grantIds.map((id) => [id, store.listAssignments(id)] as [number, Assignment[]]));
}

// AB#PAM-14, U-15.5 G-GDP-27 / G-GDP-30 (AC1, AC2, AC5): the Recent Activity feed of the rail, from the page's query string:
// feedOrder=oldest flips the order (newest first by default), feedType=<event type> keeps one event type, and page= picks the
// page of RAIL_HISTORY_PAGE_SIZE events. Unknown event types are ignored (all events shown).
export function railActivityView(entries: GrantActivityEntry[], query: URLSearchParams, path: string): RailActivityView {
  const newestFirst = query.get('feedOrder') !== 'oldest';
  const eventTypes = [...new Set(entries.map((e) => e.eventType))]
    .filter((t) => t.trim() !== '')
    .sort((a, b) => a.localeCompare(b));
  const requestedType = query.get('feedType') ?? '';
  const eventType = eventTypes.includes(requestedType) ? requestedType : '';
  const filtered = entries.filter((e) => eventType === '' || e.eventType === eventType);
  const ordered = newestFirst ? filtered : [...filtered].reverse();
  const win = pageWindow(ordered.length, parsePage(query.get('page')), RAIL_HISTORY_PAGE_SIZE);
  // The query fields the New To Old form keeps (all but the order and page) and the Filters form keeps (all but the type and page).
  const keepWithout = (name: string): [string, string][] => {
    const p = new URLSearchParams(query);
    p.delete('page');
    p.delete(name);
    return Array.from(p.entries());
  };
  return {
    entries: ordered.slice(win.start, win.end),
    total: ordered.length,
    win,
    newestFirst,
    eventType,
    eventTypes,
    sortKeep: keepWithout('feedOrder'),
    filterKeep: keepWithout('feedType'),
    formAction: path,
    hrefFor: (page) => {
      const p = new URLSearchParams(query);
      p.set('page', String(page));
      return `${path}?${p.toString()}`;
    },
  };
}

// AB#ST-016, criteria 1-3 (FR-GDP-05): the Grant Detail right rail of a grant: its active alerts, its recipient's State and
// UEI, and the history events (newest first, paged and filtered by the request's query string).
export function grantRailData(store: ContactStore, grant: GrantRow, url: URL): GrantRailData {
  const details = store.grantRecipientDetails(grant.id);
  return {
    // AB#PAM-10, round 2: the grant's own alerts (read by its id in SQL).
    alerts: store.listActiveAlertNamesOfGrant(grant.id),
    recipient: grant.recipient,
    recipientState: details.recipientState,
    ein: details.ein,
    uei: details.uei,
    ueiRegistrationStatus: details.ueiRegistrationStatus,
    ueiExpirationDate: details.ueiExpirationDate,
    activity: railActivityView(store.listGrantActivity(grant.id, GRANT_ACTIVITY_LIMIT), url.searchParams, url.pathname),
    // AB#ST-061, criterion 1 (UPV2_GRANT.USASPENDING_URL): the grant's USASpending link (shown only when recorded).
    usaspendingUrl: store.getGrantUsaspendingUrl(grant.id),
  };
}

// AB#PAM-10, criterion 4 (FR-GDP-10): the Contacts tab of a grant: its primary assignment cards, its upcoming and expired
// assignments (Status and Source), and its grant associations (the other grants of its recipient, read by SQL filters on the
// recipient; a grant with no recipient has none).
// AB#PAM-10, criterion 4 / round 2 (performance): the associations are one page read in SQL (LIMIT and OFFSET, the grant itself
// left out in the query), with the total count of all associations. The page is the grid's ?page= and ?size= (the same paging
// as the other grids); a page past the end is clamped to the last page, as gridPaging does.
// AB#PAM-14, U-15.5 G-GDP-33 / AC9 (FR-GDP-10): the Grant Associations are the other contacts linked to the grant (Name, Phone,
// Email, Role, Source), not the recipient's other grants.
// AB#R-57, criteria 3-4: each list has its own search keyword (?cu= for Upcoming and Expired, ?ca= for Grant Associations). A keyword
// narrows only its own list; the lists sort by Name, A to Z.
export function grantContactsViewFor(store: ContactStore, grant: GrantRow, params: URLSearchParams = new URLSearchParams()): GrantContactsView {
  const search = {
    upcoming: (params.get('cu') ?? '').trim().slice(0, 200),
    associations: (params.get('ca') ?? '').trim().slice(0, 200),
  };
  const byName = <T extends { name: string }>(rows: T[]): T[] => [...rows].sort((a, b) => a.name.localeCompare(b.name));
  return {
    primary: store.listPrimaryAssignments(grant.id),
    upcomingExpired: byName(store.listUpcomingExpiredAssignments(grant.id).filter((r) => containsKeyword(r, search.upcoming))),
    associations: byName(store.listGrantAssociationContacts(grant.id).filter((r) => containsKeyword(r, search.associations))),
    search,
  };
}

// AB#R-57, criterion 3: a row matches when the keyword is part of its name, phone, email, role, source or status (case-insensitive).
function containsKeyword(row: { name: string; phone: string; email: string; role: string; source: string; status?: string }, keyword: string): boolean {
  if (keyword === '') return true;
  const k = keyword.toLowerCase();
  return [row.name, row.phone, row.email, row.role, row.source, row.status ?? ''].some((v) => v.toLowerCase().includes(k));
}

// The pieces of the grant views that ContactsByGrant draws through render functions (see GrantViewRenderers): the alert
// badges, payment request alert cards, metric tiles and the Grant Detail right rail.
export const GRANT_VIEW_RENDERERS: GrantViewRenderers = {
  alerts: (alerts) => createElement(AlertBadges, { alerts }),
  paymentAlerts: (items) => createElement(PaymentRequestAlertCards, { items }),
  metricTiles: (tiles) => createElement(GrantMetricTiles, { tiles }),
  rail: (rail, assignments) => createElement(GrantDetailRightRail, { rail, assignments }),
  // AB#PAM-14, U-15.2 G-GDP-07 (AC1): the Grant Summary card of the main column.
  summary: (summary) => createElement(GrantSummaryCard, { summary }),
  // AB#R-56, criteria 1-4: the History tab is the full-width History card (events as grey cards, 5 a page).
  history: (view) => createElement(GrantHistoryCard, { view }),
  // AB#ST-017, criteria 1-7 (FR-GDP-06): the Financial Summary of Grant Information.
  financialSummary: (props) => createElement(FinancialSummary, props),
  // AB#ST-009, criteria 1-4 (FR-GRT-02): the obligation period chart of the Grants page.
  obligationChart: (props) => createElement(ObligationPeriodChart, props),
};
