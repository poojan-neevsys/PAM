import http from 'node:http';
import { createElement } from 'react';
import { savedFilterQuery } from '../ContactsByGrant';
import type { GrantContactsView, GrantViewRenderers } from '../ContactsByGrant';
import { GrantMetricTiles } from '../GrantMetricTilesView';
import { obligationBucket } from '../grantObligationPeriod';
import type { ObligationKey } from '../grantObligationPeriod';
import { GRANT_GRID_ID, gridColumnKeysFor, pickerChecked } from '../gridColumns';
import { ContactStore, GRANT_STATUS_DEFAULTS, GRANT_STATUS_OPTIONS } from '../contactStore';
import type { Assignment, GrantFilters, GrantRow, GroupRecordKind } from '../contactStore';
import { GRANT_ACTIVITY_LIMIT, GrantDetailRightRail } from '../GrantDetailRightRail';
import type { GrantRailData } from '../GrantDetailRightRail';
import { GrantHistorySection } from '../GrantHistory';
import { parseFinancialFilter } from '../financialSummary';
import type { FinancialFilter } from '../financialSummary';
import { FinancialSummary } from '../FinancialSummaryView';
import { ObligationPeriodChart } from '../ObligationPeriodChart';
import { paymentRequestDetailHref } from '../RecordLinks';
import { AlertBadges } from '../PaymentRequestsQueue';
import { defaultPageSize, gridPaging, parsePage, parsePageSize } from '../Pager';
import { PaymentRequestAlertCards } from '../PaymentRequestDetail';
import type { PaymentRequestAlertCardItem } from '../PaymentRequestDetail';
import { currentUser } from './access';
import { distinctSorted, multiParam } from './context';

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
  return {
    keyword: (p.get('q') ?? '').slice(0, 100),
    filters: {
      portfolio: multiParam(p, 'portfolio'),
      region: multiParam(p, 'region'),
      grantProgram: multiParam(p, 'grantProgram'),
      programOffice: multiParam(p, 'programOffice'),
      // AB#ST-010, AC5 (FR-GRT-03): Recipient, GMM/MGM, Project End Date and Alert filters.
      recipient: multiParam(p, 'recipient'),
      gsModule: multiParam(p, 'gsModule'),
      projectEnd: multiParam(p, 'projectEnd'),
      alert: multiParam(p, 'alert'),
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
export function grantAlertsByGrant(store: ContactStore): Map<number, string[]> {
  const byGrant = new Map<number, string[]>();
  for (const a of store.listActiveGrantAlerts()) {
    const list = byGrant.get(a.grantId) ?? [];
    if (!list.includes(a.alert)) list.push(a.alert);
    byGrant.set(a.grantId, list);
  }
  return byGrant;
}

// AB#ST-012, FR-GRID-02: the choices of each Grants filter, from the not-closed grants.
export function grantFilterOptions(store: ContactStore): Record<string, string[]> {
  const grants = store.listGrants();
  const values = (pick: (g: GrantRow) => string[]) => distinctSorted(grants.flatMap(pick));
  // AB#ST-010, AC5: the Alert choices are the active alert types of the listed grants.
  const listed = new Set(grants.map((g) => g.id));
  return {
    portfolio: distinctSorted(store.listGrantPortfolios()),
    region: values((g) => [g.region]),
    grantProgram: values((g) => [g.grantProgram]),
    programOffice: values((g) => [g.programOffice]),
    recipient: values((g) => [g.recipient]),
    gsModule: values((g) => [g.gsModule]),
    projectEnd: values((g) => [g.projectPeriodEnd ?? '']),
    alert: distinctSorted(store.listActiveGrantAlerts().filter((a) => listed.has(a.grantId)).map((a) => a.alert)),
    status: [...GRANT_STATUS_OPTIONS],
    gms: values((g) => g.people.GMS),
    gmo: values((g) => g.people.GMO),
    po: values((g) => g.people.PO),
    pao: values((g) => g.people.PAO),
    ao: values((g) => g.people.AO),
    pipd: values((g) => g.people['PI/PD']),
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

// AB#ST-009, criteria 1-4 (FR-GRT-02, BR-GEN-09): the obligation bucket of each grant, from its current budget period.
// The lookup reads each grant once; a grant with no recorded budget period has no bucket (null).
export function obligationBucketLookup(store: ContactStore, now: Date): (grantId: number) => ObligationKey | null {
  const cache = new Map<number, ObligationKey | null>();
  return (grantId) => {
    if (!cache.has(grantId)) {
      const g = store.getGrant(grantId);
      cache.set(grantId, g ? obligationBucket(g.currentBudgetStart, g.currentBudgetEnd, now) : null);
    }
    return cache.get(grantId) ?? null;
  };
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

// AB#ST-016, criteria 1-3 (FR-GDP-05): the Grant Detail right rail of a grant: its active alerts, its recipient's State and
// UEI, and the latest history events (newest first).
export function grantRailData(store: ContactStore, grant: GrantRow): GrantRailData {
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
    activity: store.listGrantActivity(grant.id, GRANT_ACTIVITY_LIMIT),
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
export function grantContactsViewFor(store: ContactStore, grant: GrantRow, url: URL): GrantContactsView {
  const hasRecipient = grant.recipient.trim() !== '';
  const filters: GrantFilters = { recipient: [grant.recipient], status: [] };
  const size = parsePageSize(url.searchParams.get('size'), defaultPageSize('other'));
  const requestedOffset = (parsePage(url.searchParams.get('page')) - 1) * size;
  let found = hasRecipient
    ? store.listGrantsPage(filters, { limit: size, offset: requestedOffset }, grant.id)
    : { rows: [] as GrantRow[], total: 0 };
  const paging = gridPaging(url.searchParams, url.pathname, found.total, size);
  if (hasRecipient && paging.win.start !== requestedOffset) {
    found = store.listGrantsPage(filters, { limit: size, offset: paging.win.start }, grant.id);
  }
  return {
    primary: store.listPrimaryAssignments(grant.id),
    upcomingExpired: store.listUpcomingExpiredAssignments(grant.id),
    associations: found.rows,
    associationsTotal: found.total,
    associationsPaging: paging,
  };
}

// The pieces of the grant views that ContactsByGrant draws through render functions (see GrantViewRenderers): the alert
// badges, payment request alert cards, metric tiles and the Grant Detail right rail.
export const GRANT_VIEW_RENDERERS: GrantViewRenderers = {
  alerts: (alerts) => createElement(AlertBadges, { alerts }),
  paymentAlerts: (items) => createElement(PaymentRequestAlertCards, { items }),
  metricTiles: (tiles) => createElement(GrantMetricTiles, { tiles }),
  rail: (rail, assignments) => createElement(GrantDetailRightRail, { rail, assignments }),
  history: (view) => createElement(GrantHistorySection, { view }),
  // AB#ST-017, criteria 1-7 (FR-GDP-06): the Financial Summary of Grant Information.
  financialSummary: (props) => createElement(FinancialSummary, props),
  // AB#ST-009, criteria 1-4 (FR-GRT-02): the obligation period chart of the Grants page.
  obligationChart: (props) => createElement(ObligationPeriodChart, props),
};
