import http from 'node:http';
import https from 'node:https';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { TLS_MIN_VERSION, fipsModeError, isForwardedHttps, platformTerminatesTls, readTlsFiles, transportConfigError } from './transportSecurity';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContactsPage, contactGridRows } from './ContactsPage';
import { CONTACTS_BY_GRANT_PATH, ContactsByGrant, assignmentRoleLabel, gridCellText, matchesGrantKeyword, parseGrantDetailTab, queryFor, savedFilterQuery } from './ContactsByGrant';
import type { GrantContactsView, GrantViewRenderers } from './ContactsByGrant';
import { GrantMetricTiles } from './GrantMetricTilesView';
import { grantMetricTiles } from './grantMetricTiles';
import { countObligationBuckets, obligationBucket, parseObligationKey } from './grantObligationPeriod';
import type { ObligationKey } from './grantObligationPeriod';
import { SavedFiltersPage } from './SavedFilters';
import { GRANT_GRID_ID, GRANT_GRID_OPTIONAL_COLUMNS, GRID_PAGE_PATHS, gridColumnKeysFor, gridIdForPath, parseGridColumnKeys, pickerChecked } from './gridColumns';
import { buildXlsx, dateOrText, exportFileName, readExportMaxRows } from './xlsxExport';
import type { XlsxCell } from './xlsxExport';
import { EMPTY_VALUE } from './emptyValue';
import { MY_PAM_ACTIVITY_LIMIT, isRecordPagePath, recordUserActivity } from './userActivity';
import { readMyPamActivity } from './myPamActivity';
import { CONTACTS_BY_RECIPIENT_EXPORT_PATH, CONTACTS_BY_RECIPIENT_PATH, ContactsByRecipient, NAMELESS_RECIPIENT_KEY_PREFIX, matchesAssignmentKeyword, recipientMatchesKeyword, recipientSelectionKey, recipientUei } from './ContactsByRecipient';
import { RecipientGrid } from './RecipientGridView';
import { daysFromExpiration, parseRecipientGridTab, recipientGridName } from './recipientGrid';
import type { RecipientGridFilters, RecipientGridRow, RecipientGridTab } from './recipientGrid';
import { ContactsByContact, contactMatchesKeyword } from './ContactsByContact';
import { ReportsPage } from './ReportsPage';
import { NotesReport } from './NotesReport';
import type { NoteRow } from './NotesReport';
import { AlertMetricsPage } from './AlertMetricsPage';
import { UserMetricsPage, UserMetricsSummary, UserMetricsView } from './UserMetricsPage';
import { CombinedMetricsPage } from './CombinedMetricsPage';
import { ADMIN_USER_GROUPS, createUser, normalizeEmail, provisionSignedInUser, savedAccessFor, setUserGroups, setUserStatus, UserAdminError, userAdminPage } from './userAdmin';
import { SETTINGS, applySavedSettings, saveSettings, settingsPage } from './settings';
import { loadRepoEnvFile } from './envFile';
import { emailTemplatesPage } from './emailTemplateAdmin';
import { dataLoadMonitorPage } from './dataLoadMonitor';
import { JOB_SWITCHED_OFF, auditJobRerun, isJobOn, isNightlyJobCode, rerunNightlyJob, setJobSwitch } from './nightlyChain';
import { isSchedulerEnabled, startPamScheduler } from './pamScheduler';
import { parseUserMetricsTab, readUserMetrics, recordUserAccount, userAccountFiltersFrom, userAccountMetricFiltersFrom, userActivityFiltersFrom, userLoginFiltersFrom } from './userMetrics';
import { alertMetricFiltersFrom, alertMetricOptions, alertMetricRange, alertMetricSeries, alertMetricTypeNames, filterAlertMetricRows, readAlertMetricRows } from './alertMetrics';
import { AssignmentAlertsReport } from './AssignmentAlertsReport';
import { ASSIGNMENT_ALERT_TYPES, assignmentAlertRows, assignmentAlertTiles, parseAssignmentAlertTab } from './assignmentAlerts';
import type { AssignmentAlertFilters, AssignmentAlertGrant, AssignmentAlertTab } from './assignmentAlerts';
import { CarryoverAlertsReport } from './CarryoverAlertsReport';
import { CARRYOVER_ALERT, CARRYOVER_EXPORT_HEADERS, carryoverAlertRows, carryoverFilterOptions, carryoverFiltersFrom, carryoverTile, carryoverTotals, filterCarryoverRows } from './carryoverAlerts';
import { FIXED_LIST_GRANT_PROGRAMS, FIXED_LIST_GS_MODULES, FIXED_LIST_PORTFOLIOS, FIXED_LIST_PROGRAM_OFFICES, FIXED_LIST_REGIONS, fixedListValues } from './fixedValueLists';
import { CloseoutAlertsReport } from './CloseoutAlertsReport';
import { CLOSEOUT_EXPORT_HEADERS, closeoutAlertRows, closeoutFilterOptions, closeoutFiltersFrom, closeoutTiles, filterCloseoutRows } from './closeoutAlerts';
import { DrawdownAlertsReport } from './DrawdownAlertsReport';
import { DRAWDOWN_EXPORT_HEADERS, drawdownAlertRows, drawdownFilterOptions, drawdownFiltersFrom, drawdownTiles, filterDrawdownRows, parseDrawdownTab } from './drawdownAlerts';
import type { DrawdownAlertFilters, DrawdownTab } from './drawdownAlerts';
import { AmendmentAlertsReport } from './AmendmentAlertsReport';
import { PAA_ALERT_TYPES, PAA_DEFAULT_SUBSTATUS, PAA_SUBSTATUSES, amendmentAlertRows, amendmentTiles, filterAmendmentRows, paaAlertBreakdown, paaSubstatusBreakdown, parseAmendmentTab } from './amendmentAlerts';
import type { AmendmentAlertFilters, AmendmentTab } from './amendmentAlerts';
import { NccAlertsReport } from './NccAlertsReport';
import { NCC_EXPORT_HEADERS, NCC_ALERT_TYPES, NCC_SUBSTATUSES, filterNccAlertRows, nccAlertBreakdown, nccAlertRows, nccAlertTiles, nccFilterOptions, nccSubstatusBreakdown, parseNccAlertTab } from './nccAlerts';
import type { NccAlertFilters, NccAlertTab } from './nccAlerts';
import { Sf425AlertsReport } from './Sf425AlertsReport';
import { SF425_ALERT_NAMES, filterSf425AlertRows, parseSf425AlertsTab, sf425AlertRows, sf425AlertTiles, sf425FilterOptions, sf425StatusBreakdown } from './sf425Alerts';
import type { Sf425AlertFilters, Sf425AlertsTab, Sf425TrendSeries } from './sf425Alerts';
import { recipientMetricsFromAggregates } from './recipientMetrics';
import { RecipientAlertsReport } from './RecipientAlertsReport';
import { UEI_ALERT_TYPES, parseRecipientAlertsView, ueiAlertView } from './recipientAlerts';
import type { RecipientAlertsView } from './recipientAlerts';
import { trendDaysFor } from './metricTrends';
import { PaymentRequestAlertsReport } from './PaymentRequestAlertsReportView';
import { PR_ALERT_DECISIONS, PR_ALERT_STATUSES, dateFilterValue, filterPaymentRequestAlertRows, parsePaymentRequestAlertsTab, paymentRequestAlertRows, paymentRequestAlertTabRows, paymentRequestAlertTiles, paymentRequestDecisionBreakdown, paymentRequestStatusBreakdown } from './paymentRequestAlertsReport';
import type { PaymentRequestAlertFilters, PaymentRequestAlertsTab } from './paymentRequestAlertsReport';
import type { ChartItem } from './AlertCharts';
import { ContactDetail } from './ContactDetail';
import { AddRecipientContact, POP_11_MESSAGE } from './AddRecipientContact';
import type { AddRecipientContactProps, WizardOrigin, WizardState } from './AddRecipientContact';
import { EditRecipientContact } from './EditRecipientContact';
import type { EditRecipientContactProps } from './EditRecipientContact';
import { SendEmail, TO_INVALID_MESSAGE, REQUIRED_MESSAGE, CUSTOM_CLOSING, SEND_EMAIL_SCRIPT, fillPlaceholders, convertEmailTemplateToEmailText, parseAddresses, isValidAddress, sanitizeHtml, htmlToText } from './SendEmail';
import { smtpMailer } from './mailer';
import type { Mailer } from './mailer';
import type { EmailContact } from './SendEmail';
import { ContactStore,validateContact, validateRecipientContact } from './contactStore';
import type { Assignment, ContactFilters, GrantFilters, GrantRow, GroupRecordKind, RecipientFilters, RecipientGridGrant, RecipientGridGroup, RecipientRow } from './contactStore';
import { GRANT_ROLES, GRANT_STATUS_DEFAULTS, GRANT_STATUS_OPTIONS, GRANTS_SAVED_FILTER_GRID } from './contactStore';
import { GroupRecordPage } from './GroupRecordPage';
import { GRANT_ACTIVITY_LIMIT, GrantDetailRightRail } from './GrantDetailRightRail';
import type { GrantRailData } from './GrantDetailRightRail';
import { GrantHistorySection, RecipientHistoryPage, grantHistoryView, recipientHistoryView } from './GrantHistory';
import { RecipientContactsSection, RecipientDetailFrame, RecipientInformation } from './RecipientDetail';
import type { RecipientSummary } from './RecipientDetail';
import { paaRowsFor } from './postAwardAmendments';
import { nccRowsFor } from './ncc';
import { financialSummaryRows, parseFinancialFilter } from './financialSummary';
import type { FinancialFilter } from './financialSummary';
import { FinancialSummary } from './FinancialSummaryView';
import { ObligationPeriodChart } from './ObligationPeriodChart';
import { SentEmailView } from './SentEmailView';
import { grantProgramHref, paymentRequestDetailHref, portfolioHref, programOfficeHref } from './RecordLinks';
import { demoTablesEmpty, seedDemoData, seedDemoGrantDetails, seedEmailTemplates } from './seed';
import { isAssignmentEditEnabled, isContactEditEnabled, isUpstreamWritebackEnabled, testModeStartupError } from './featureFlags';
import { writebackWithRetry, unconfiguredUpstreamClient } from './upstreamWriteback';
import type { UpstreamClient } from './upstreamWriteback';
import { EditGrantorAssignment, validateAssignmentChoices, CONFIRM_ASSIGNMENT_SCRIPT, ASSIGNMENT_SELECTION_SCRIPT } from './EditGrantorAssignment';
import { htmlPage, homeShell, contactsShell, isProductionDeployment, ADMINISTRATOR_GROUP, COMBINED_METRICS_GROUPS, FEATURE_MPA_ROUTING_GROUP, OGM_TECH_GROUP, PAM_CSS, PAYMENT_REVIEW_INBOX_VIEW_GROUPS, SESSION_IDLE_MS, USER_ADMIN_GROUPS, USER_METRICS_GROUPS, setDataFreshnessSource, setNavContextSource } from './layout';
import type { NavContext } from './layout';
import { dataFreshnessText, readDataLoadedAtSetting } from './dataFreshness';
import { HomePage, HOME_SCRIPT, sortOldestFirst } from './Home';
import type { HomeFilters, HomeSortKey } from './Home';
import { AlertBadges, PaymentRequestsQueue, QUEUE_SCRIPT, QUEUE_CHANGE_SCRIPT, QUEUE_SORT_KEYS, defaultQueueTab, parseQueueTab, queueExportTable, queueRowsFor, sortQueueRows } from './PaymentRequestsQueue';
import type { QueueFilters, QueueSortKey } from './PaymentRequestsQueue';
import { LOAD_MORE_STEP, Pager, clampLoadMoreShown, defaultPageSize, gridPaging, parseLoadMoreShown, parsePage, parsePageSize } from './Pager';
import { PaymentRequestAlertCards, PaymentRequestDetail, formatAmountValue, parseDetailTab } from './PaymentRequestDetail';
import type { PaymentRequestAlertCardItem } from './PaymentRequestDetail';
import { DECISION_ALREADY_SUBMITTED_SUBJECT, DECISION_SOURCE_IN_APP, isAlreadySubmittedError, isPaymentRequestOwner, processMpaDecisionEmail, readRequestDecisionStamp, readRequestRejectionReason, readReturnOfFundsResponse, recordPaymentRequestDecision, recordPaymentRequestUpdate } from './mpaDecision';
import { extractAddress, processMpaIntakeMessage, readMpaIntakeSettings, readPaymentRequestAttachments } from './mpaIntake';
import type { MpaIntakeMessage } from './mpaIntake';
import { SIMULATE_FAILED_MESSAGE, SIMULATE_SCRIPT, SimulatePmsEmailPage, decisionResultText, intakeResultText, parseSimulatedEmail } from './SimulatePmsEmail';
import type { SimulatePmsEmailPageProps, SimulationResult } from './SimulatePmsEmail';
import { isDecidedRequest, PMT_REQ_TAGS, paymentRequestAlertList, RETURN_OF_FUNDS_OPTIONS, RETURN_OF_FUNDS_REOPEN_OPTION, RETURN_OF_FUNDS_REQUIRED_MESSAGE, validateRejectReason, validateUpdateRequestValues, VALUE_REQUIRED_MESSAGE } from './paymentRequestAlerts';
import type { UpdateRequestValues } from './paymentRequestAlerts';
import { ApproveConfirmDialog } from './ApproveDialog';
import { RejectConfirmDialog, RejectReasonDialog } from './RejectDialog';
import { CancelDialog } from './CancelDialog';
import { issueApproveConfirmToken, issueRejectConfirmToken, verifyApproveConfirmToken, verifyRejectConfirmToken } from './approveConfirmAck';
import { ReturnOfFundsDialog, RETURN_OF_FUNDS_SCRIPT } from './ReturnOfFundsDialog';
import type { ReturnOfFundsDialogProps, ReturnOfFundsValues } from './ReturnOfFundsDialog';
import { UpdateRequestDialog, UPDATE_REQUEST_SCRIPT } from './UpdateRequestDialog';
import type { UpdateRequestDialogProps } from './UpdateRequestDialog';
import { UpdateRoutingDialog } from './UpdateRoutingDialog';
import type { UpdateRoutingDialogProps } from './UpdateRoutingDialog';
import { matchUpdateRouting, readUpdateRoutingStored, validateUpdateRoutingValues } from './mpaUpdateRouting';
import type { UpdateRoutingValues } from './mpaUpdateRouting';
import { issueReopenAck, verifyReopenAck } from './returnOfFundsAck';
import { GrantProgramRoutingForm, PaymentReviewInboxes } from './PaymentReviewInboxes';
import { MAX_INBOX_EMAIL_ROWS, listAddableGrantPrograms, readInboxEmailDomain, readPaymentReviewInboxGroups, saveGrantProgramInboxes } from './paymentReviewInbox';
import { azurePrincipalOf, endSession, isAllowedEmailDomain, isAzureAuthOn, readAdminEmails, readAllowedEmailDomain, readDefaultGroups, readSignInEvents, readSsoLoginUrl, readSsoLogoutUrl, readSupportMailbox, recordSignInEvent, safeReturnPath, ssoLoginUrlError, ssoRedirectLocation, startSession, supportMailboxError, touchSession } from './signIn';
import type { AzurePrincipal, SignInResult } from './signIn';

// AB#ST-065, criterion 6 (AC6): the in-app answer when a decision is made on a request that is already decided. The page
// shows "A Decision Has Already Been Submitted" to the user; no request detail beyond the Request ID is shown.
function alreadySubmittedPage(requestRef: string): string {
  return htmlPage(
    DECISION_ALREADY_SUBMITTED_SUBJECT,
    renderToStaticMarkup(
      createElement(
        'main',
        null,
        createElement('h1', null, DECISION_ALREADY_SUBMITTED_SUBJECT),
        createElement('p', { role: 'status' }, `A decision has already been submitted for ${requestRef}. Only the first valid decision is recorded.`)
      )
    ),
    `/payment-requests/${requestRef}`
  );
}
import { noAccessPage, signInFailedPage, userLoginsPage } from './signInPages';
import { errorText, healthReport, logEvent, recordRepeatedError, withEmailFailureAlerts } from './opsMonitoring';

// AB#P-10, criterion 8: every report, in the order of the Reports menu (the landing page links to each one).
const REPORT_LINKS: { label: string; href: string }[] = [
  { label: 'Assignment Alerts', href: '/reports/assignment-alerts' },
  { label: 'Carryover', href: '/reports/carryover-alerts' },
  { label: 'Closeout Alerts', href: '/reports/closeout-alerts' },
  { label: 'Drawdown Alerts', href: '/reports/drawdown-alerts' },
  { label: 'Amendment (PAA) Alerts', href: '/reports/amendment-alerts' },
  { label: 'NCC Alerts', href: '/reports/ncc-alerts' },
  { label: 'SF-425s', href: '/reports/sf425-alerts' },
  { label: 'Recipient Alerts', href: '/reports/recipient-alerts' },
  { label: 'Payment Request Alerts', href: '/reports/payment-request-alerts' },
  { label: 'Notes', href: '/reports/notes' },
];

// Sort order from "order=<column>:<asc|desc>" (header buttons); anything else falls back to First Name A-Z.
function parseOrder(p: URLSearchParams): { sort: 'firstName' | 'lastName' | 'email'; dir: 'asc' | 'desc' } {
  const [col, d] = (p.get('order') ?? '').split(':');
  const sort = col === 'lastName' || col === 'email' ? col : p.get('sort') === 'email' && !col ? 'email' : 'firstName';
  return { sort, dir: d === 'desc' ? 'desc' : 'asc' };
}

function render(
  store: ContactStore,
  props: {
    mode?: 'add' | 'edit';
    selectedId?: number;
    error?: string;
    query?: string;
    sort?: 'firstName' | 'lastName' | 'email';
    dir?: 'asc' | 'desc';
    // AB#ST-013, FR-GRID-03: the request's query string carries the page and rows per page of the Contacts grid.
    search?: URLSearchParams;
  }
): string {
  const { search = new URLSearchParams(), ...rest } = props;
  // AB#ST-014, criterion 1: the filter and sort run once here, and only the requested page of rows goes to the page.
  const contacts = store.list();
  const matching = contactGridRows(contacts, rest.query ?? '', rest.sort ?? 'firstName', rest.dir ?? 'asc');
  const paging = gridPaging(search, '/', matching.length, defaultPageSize('other'));
  const page = renderToStaticMarkup(
    createElement(ContactsPage, {
      contacts,
      ...rest,
      pageRows: matching.slice(paging.win.start, paging.win.end),
      total: matching.length,
      pagingFor: () => paging,
    })
  );
  return htmlPage('Contacts', page, '/');
}

// ST-007 AC1: type-ahead for step 1; builds the suggestion list with DOM text nodes (no raw HTML).
const TYPE_AHEAD_SCRIPT = `(function(){
var i=document.getElementById('f-q'),box=document.getElementById('suggestions'),s=document.querySelector('input[name=start]'),o=document.querySelector('input[name=origin]');
if(!i||!box)return;var t,n=0;
function hid(f,k,v){var e=document.createElement('input');e.type='hidden';e.name=k;e.value=v;f.appendChild(e);}
function show(list){box.textContent='';
if(!list.length){var p=document.createElement('p');p.textContent='No matching contacts found.';box.appendChild(p);return;}
var ul=document.createElement('ul');ul.setAttribute('aria-label','Matching contacts');
list.forEach(function(c){var li=document.createElement('li'),f=document.createElement('form');f.method='post';f.action='/recipient-contacts/new';
hid(f,'step','1');hid(f,'action','choose');hid(f,'origin',o?o.value:'');hid(f,'start',s?s.value:'');hid(f,'q',i.value);hid(f,'name',c.name);hid(f,'email',c.email);
f.appendChild(document.createTextNode(c.name+' ('+c.email+') - Source: '+c.source+' '));
var b=document.createElement('button');b.type='submit';b.textContent='Choose '+c.name;f.appendChild(b);li.appendChild(f);ul.appendChild(li);});
box.appendChild(ul);}
function go(){var q=i.value.trim(),k=++n;if(!q){box.textContent='';return;}
fetch('/recipient-contacts/search?q='+encodeURIComponent(q)).then(function(r){return r.ok?r.json():[];}).then(function(l){if(k===n)show(l);}).catch(function(){});}
i.addEventListener('input',function(){clearTimeout(t);t=setTimeout(go,200);});
})();`;

// AB#FIX-08, criterion 1: the Azure Container Apps sign-in headers of this request (see azurePrincipalOf in signIn.ts).
function azurePrincipal(req: http.IncomingMessage): AzurePrincipal | undefined {
  const hdr = (n: string) => {
    const v = req.headers[n];
    return Array.isArray(v) ? v[0] ?? '' : v ?? '';
  };
  return azurePrincipalOf(hdr('x-ms-client-principal-name'), hdr('x-ms-client-principal'));
}

// ST-009 AC1: the signed-in user. Identity headers set by the authenticating reverse proxy are
// trusted only when PAM_TRUST_PROXY_AUTH=true (the proxy must strip client-supplied copies).
// There is no static fallback identity: without a per-request principal the request is refused.
// AB#FIX-08, criterion 1: with PAM_TRUST_AZURE_AUTH=true the user comes from the Azure headers instead, and the proxy headers are
// not read (so a client cannot supply them on Azure). Criterion 2 is checked in resolveAccess, so another domain gets "No access".
function currentUser(req: http.IncomingMessage): { name: string; email: string } | undefined {
  if (isAzureAuthOn()) {
    const principal = azurePrincipal(req);
    if (!principal) return undefined;
    return { name: principal.displayName !== '' ? principal.displayName : principal.email, email: principal.email };
  }
  const trust = process.env.PAM_TRUST_PROXY_AUTH?.trim().toLowerCase() === 'true';
  if (!trust) return undefined;
  const hdr = (n: string) => {
    const v = req.headers[n];
    return (Array.isArray(v) ? v[0] : v ?? '').slice(0, 254).trim();
  };
  const email = hdr('x-pam-user-email');
  const name = hdr('x-pam-user-name');
  if (!isValidAddress(email) || name === '') return undefined;
  return { name, email };
}

// ST-018: group membership came from the trusted proxy header (comma-separated). AB#ST-055: no longer used for access; the
// groups come from the mapped PAM user (resolveAccess). Kept only as a helper.
function headerGroups(req: http.IncomingMessage): Set<string> {
  if (!currentUser(req)) return new Set();
  const v = req.headers['x-pam-user-groups'];
  const raw = (Array.isArray(v) ? v.join(',') : v ?? '').slice(0, 2000);
  return new Set(raw.split(',').map((g) => g.trim()).filter((g) => g !== ''));
}

// AB#ST-013, criteria 2-4 (FR-ADM-01): the account status and groups that decide access for one request. A user the administrator
// manages (has a row in PAM_APP_USER) uses the status and groups saved there; any other signed-in user keeps the trusted SSO values.
// The access is resolved once per request (createServer) and read by every check below.
interface RequestAccess {
  active: boolean;
  groups: Set<string>;
}
const requestAccess = new WeakMap<http.IncomingMessage, RequestAccess>();

// AB#ST-055, criterion 1 (TR-INT-01): the signed-in identity (email, from HHS AMS SSO through the proxy) is mapped to its PAM user
// (PAM_APP_USER, matched by the normalised email). The PAM user's status and groups (PAM_APP_USER_GROUP) decide access. An identity
// with no PAM user record cannot be mapped, so it gets no access: proxy-supplied status and groups are not used for it.
// Fails closed: when the mapping cannot be read, the user has no access.
function resolveAccess(req: http.IncomingMessage, dbPath: string): RequestAccess {
  const user = currentUser(req);
  if (!user) return { active: false, groups: new Set() };
  try {
    if (isAzureAuthOn()) {
      // AB#FIX-08, criterion 2: only the allowed email domain gets access; any other email has no access (the "No access" page).
      const principal = azurePrincipal(req);
      if (!principal || !isAllowedEmailDomain(principal.email, readAllowedEmailDomain())) {
        return { active: false, groups: new Set() };
      }
      // AB#FIX-08, criteria 3-4: the first time an allowed email signs in, its PAM user is created (an existing user, active or
      // deactivated, is never changed here). Emails in PAM_ADMIN_EMAILS get every role, feature and admin group.
      if (savedAccessFor(dbPath, principal.email) === undefined) {
        const isAdmin = readAdminEmails().includes(principal.email.toLowerCase());
        provisionSignedInUser(dbPath, {
          email: principal.email,
          displayName: principal.displayName,
          groups: isAdmin ? [...ADMIN_USER_GROUPS] : readDefaultGroups(),
          administrator: isAdmin,
        });
      }
    }
    const pamUser = savedAccessFor(dbPath, user.email);
    if (pamUser === undefined) return { active: false, groups: new Set() };
    return { active: pamUser.active, groups: new Set(pamUser.groups) };
  } catch {
    return { active: false, groups: new Set() };
  }
}

// ST-018: the groups of the signed-in user for this request (see resolveAccess).
function currentGroups(req: http.IncomingMessage): Set<string> {
  return requestAccess.get(req)?.groups ?? new Set<string>();
}

// AB#ST-003, criteria 1-4 (NFR-SEC-03): sessions are kept in the sessions table only (signIn.ts), one session per signed-in user
// (the trusted identity, keyed by the normalised email). touchSession runs on every signed-in request. A session idle for
// SESSION_IDLE_MS is ended and the request is refused; the next request with a valid sign-in starts a new session.
const sessionKey = (email: string) => email.trim().toLowerCase();

// AB#FIX-08, criterion 3 (FR-MGT-06): with Azure sign-in on, a user's sign-in is recorded once per session. The first request of a
// session creates its row (touchSession returns undefined), and that request records the sign-in. Sign-out ends the session, so
// the next sign-in is recorded again. Without Azure sign-in every sign-in is recorded (as before).
function recordSignInOutcome(dbPath: string, email: string, result: SignInResult, newSession: boolean): void {
  if (isAzureAuthOn() && !newSession) return;
  recordSignInEvent(dbPath, 'sign_in', result, email);
}

// AB#ST-002, criteria 1-4: the top navigation needs the signed-in user, the groups and the request path of the request
// being served. AsyncLocalStorage holds them per request, so the shared page shells (layout.ts) need no extra arguments.
const navContextStorage = new AsyncLocalStorage<NavContext>();
setNavContextSource(() => navContextStorage.getStore());

// AB#ST-007, criterion 1 (FR-GEN-07): every page shows the freshness line from pam.dataLoadedAt (PAM_DATA_LOADED_AT).
setDataFreshnessSource(() => dataFreshnessText({ PAM_DATA_LOADED_AT: readDataLoadedAtSetting() }));
function navContextFor(req: http.IncomingMessage): NavContext {
  let path = '/';
  let search = '';
  try {
    const u = new URL(req.url ?? '/', 'http://localhost');
    path = u.pathname;
    search = u.search;
  } catch {
    path = '/';
    search = '';
  }
  const user = currentUser(req);
  return {
    path,
    search,
    userName: user?.name ?? '',
    groups: [...currentGroups(req)],
    csrfToken: user ? csrfTokenFor(user.email) : undefined,
  };
}

// ST-018 AC1/AC2: group policy per route. PERM-01 makes only the read-only pages below visible to
// ALL_USERS. Everything else (write actions, edit forms, search) has no permitted group defined in
// PERM-01 yet, so it is refused for everyone (empty list) rather than defaulting open. When a
// group is defined for an action, add it to the groups list of that rule.
// AB#ST-026, criteria 1-2 (PERM-11): search, filter, sort and choose columns on the grids are GET requests to these pages
// (query string) or POST /grants/columns, and the grid exports are the /export paths below. All are ALL_USERS. A caller
// outside ALL_USERS gets 403 from the check in onRequest, even when the request is made directly.
const ALL_USERS_PAGES: RegExp[] = [
  /^\/home$/,
  /^\/home\/export$/,
  /^\/$/,
  /^\/grants$/,
  // AB#ST-025 (FR-EXP-01): the Excel export of the Grants grid (ALL_USERS, the same grid as /grants).
  /^\/grants\/export$/,
  /^\/grants\/\d+$/,
  /^\/grants\/\d+\/export$/,
  // AB#ST-017, criterion 7 (FR-EXP-01): the Financial Summary export of a grant (ALL_USERS, the same rows as its screen).
  /^\/grants\/\d+\/financial-summary\/export$/,
  // AB#ST-016, criterion 3 (FR-HIS-01): the "View Email" page of a Sent Email history event (ALL_USERS, read-only).
  /^\/sent-emails\/\d+$/,
  /^\/recipients$/,
  // AB#ST-024, FR-REC-02: the Recipients grid (Active and All tabs), read-only, ALL_USERS.
  /^\/recipient-grid$/,
  // AB#ST-025 (FR-EXP-01): the Excel exports of the Recipients and By Contact grids (ALL_USERS, the same grids as their pages).
  /^\/recipients\/export$/,
  /^\/contacts-by-contact\/export$/,
  // AB#PAM-10, criterion 7 (FR-EXP-01): the Assignments panel of Contacts By Recipient exported to .xlsx (ALL_USERS).
  /^\/contacts-by-recipient\/export$/,
  // AB#ST-003 (FR-GEN-03): Recipient Detail and the FAIN-to-Grant Detail lookup (read-only, PERM-01).
  /^\/recipient-detail$/,
  /^\/grant-detail$/,
  /^\/contacts-by-contact$/,
  // AB#PAM-10, criterion 1 (FR-CON-01): the Contacts By Grant page, the Contacts menu's destination (read-only, ALL_USERS).
  /^\/contacts-by-grant$/,
  // AB#FIX-05, criterion 3 (FR-CON-02): the Contacts By Recipient page (read-only, ALL_USERS).
  /^\/contacts-by-recipient$/,
  /^\/contact-detail$/,
  // AB#ST-028, criterion 1 (PERM-25): the Reports page lists every report with no row-level restriction (ALL_USERS).
  /^\/reports$/,
  // AB#ST-001, FR-RPT-01: the Assignment Alerts report (read-only page; its Edit Assignment action has its own policy).
  /^\/reports\/assignment-alerts$/,
  // AB#ST-003, FR-RPT-02: the Carryover Alerts report (read-only page, ALL_USERS).
  /^\/reports\/carryover-alerts$/,
  // AB#P-10, criterion 1 (FR-EXP-01): the Excel export of the Carryover grid (ALL_USERS, the same rows as its screen).
  /^\/reports\/carryover-alerts\/export$/,
  // AB#P-10, criterion 1 (FR-EXP-01): the Excel exports of the other reports (ALL_USERS, the same rows as their grids).
  /^\/reports\/(assignment-alerts|closeout-alerts|drawdown-alerts|amendment-alerts|ncc-alerts|sf425-alerts|recipient-alerts|payment-request-alerts)\/export$/,
  // AB#ST-004, FR-RPT-03: the Closeout Alerts report (read-only page, ALL_USERS).
  /^\/reports\/closeout-alerts$/,
  // AB#ST-005, FR-RPT-04: the Drawdown Alerts report (read-only page, ALL_USERS).
  /^\/reports\/drawdown-alerts$/,
  // AB#ST-006, FR-RPT-05: the Amendment (PAA) Alerts report (read-only page, ALL_USERS).
  /^\/reports\/amendment-alerts$/,
  // AB#ST-007, FR-RPT-06: the NCC Alerts report (read-only page, ALL_USERS).
  /^\/reports\/ncc-alerts$/,
  // AB#FIX-06, FR-RPT-07: the SF-425 Alerts report (read-only page, ALL_USERS).
  /^\/reports\/sf425-alerts$/,
  // AB#ST-010, FR-RPT-09: the Recipient Alerts report, UEI view (read-only page, ALL_USERS).
  /^\/reports\/recipient-alerts$/,
  // AB#ST-009, FR-RPT-08: the Payment Request Alerts report (read-only page, ALL_USERS). Its rows are payment request data,
  // which the handler shows to FEATURE_MPA members only (PERM-01).
  /^\/reports\/payment-request-alerts$/,
  // AB#ST-028, criterion 1 (FR-UI-14): the Notes report (read-only page, ALL_USERS).
  /^\/reports\/notes$/,
  // AB#ST-022 (FR-FLT-04): Manage My Filters lists the signed-in user's own saved filters (ALL_USERS).
  /^\/saved-filters$/,
];

// Assumption: PERM-01 does not map write actions to groups. Notes and email act on the user's own
// work and are open to ALL_USERS; contact and assignment editing is limited to the OGM role groups.
const OGM_EDIT_GROUPS = ['ROLE_GMS', 'ROLE_GMO', 'ROLE_PORTFOLIO_DIRECTOR', 'ROLE_GRANT_STAFF'];

// ST-001 AC2 (account status): only an active PAM user gets in (AB#ST-055: the status is the saved PAM user's, see resolveAccess).
// A signed-in identity with no PAM user record, or a deactivated one, gives the "no access" page. Group membership is checked
// by the route policy (403). The header below is no longer read for access decisions.
const PAM_ACCOUNT_STATUS_HEADER = 'x-pam-account-status';
// AB#ST-013, criterion 2: the account status for this request (saved status for managed users, see resolveAccess).
function hasActivePamAccount(req: http.IncomingMessage): boolean {
  return requestAccess.get(req)?.active === true;
}
// AB#ST-027, criterion 1 (PERM-24): the change actions "change settings" and "re-run jobs" are allowed for ADMINISTRATORS only.
// Unlike the admin pages (USER_ADMIN_GROUPS, which also admits USER_MANAGEMENT), these POSTs check this list alone.
const ACTION_ADMIN_GROUPS: string[] = [ADMINISTRATOR_GROUP];
const ACTION_POLICY: Array<{ method: string; path: RegExp; groups: string[] }> = [
  // AB#ST-003, criteria 1-2 (NFR-SEC-03): the browser reports activity so the server idle limit follows the warning (see sessionExpired).
  { method: 'POST', path: /^\/session\/keep-alive$/, groups: ['ALL_USERS'] },
  { method: 'POST', path: /^\/home\/note$/, groups: ['ALL_USERS'] },
  { method: 'GET', path: /^\/send-email$/, groups: ['ALL_USERS'] },
  { method: 'POST', path: /^\/send-email$/, groups: ['ALL_USERS'] },
  // ST-020 (PERM-14): Add Recipient Contact (wizard and its type-ahead search) is open to ALL_USERS;
  // the route handlers additionally refuse it while pam.feature.contactEdit is off.
  { method: 'GET', path: /^\/recipient-contacts\/(new|search)$/, groups: ['ALL_USERS'] },
  { method: 'POST', path: /^\/recipient-contacts\/new$/, groups: ['ALL_USERS'] },
  // ST-021 (PERM-15): Edit Recipient Contact is open to ALL_USERS; the handler refuses it while
  // pam.feature.contactEdit is off and limits non-PAM contacts to the Comment field.
  { method: 'GET', path: /^\/recipient-contacts\/edit$/, groups: ['ALL_USERS'] },
  { method: 'POST', path: /^\/recipient-contacts\/edit$/, groups: ['ALL_USERS'] },
  // ST-022 (PERM-16): Edit Grantor Assignment is open to ALL_USERS; the handler refuses it while
  // pam.feature.assignmentEdit is off and for grants that are not MGM grants.
  { method: 'GET', path: /^\/grants\/\d+\/edit-assignment$/, groups: ['ALL_USERS'] },
  { method: 'POST', path: /^\/grants\/\d+\/edit-assignment$/, groups: ['ALL_USERS'] },
  // ST-015 (FR-GRID-05): saving the Grants grid columns is open to ALL_USERS (each user saves their own choice).
  { method: 'POST', path: /^\/grants\/columns$/, groups: ['ALL_USERS'] },
  // AB#ST-017, criterion 7 (FR-FLT-05): saving the Financial Summary's Active / All choice (ALL_USERS; the user's own choice).
  { method: 'POST', path: /^\/grants\/\d+\/financial-summary\/filter$/, groups: ['ALL_USERS'] },
  // AB#ST-022 (FR-FLT-04): the star (set or unset default) and the confirmed delete of the user's own saved filters.
  // AB#ST-027, criteria 1-2 (PERM-12): ALL_USERS; the store matches USER_EMAIL, so another user's filter id answers 404.
  { method: 'POST', path: /^\/saved-filters\/(default|delete)$/, groups: ['ALL_USERS'] },
  // AB#ST-023 (FR-FLT-05): "Save filter" on Grant Detail saves the user's own filter under a name (ALL_USERS).
  { method: 'POST', path: /^\/saved-filters\/save$/, groups: ['ALL_USERS'] },
  { method: 'POST', path: /^\/contacts(\/\d+)?$/, groups: OGM_EDIT_GROUPS },
  // ST-017 (FR-MPA-08): Approve / Reject / Cancel of a payment request belong to FEATURE_MPA, like its detail page.
  { method: 'POST', path: /^\/payment-requests\/PA-\d{8}-\d{8}\/decision$/, groups: ['FEATURE_MPA'] },
  // ST-028 (PERM-17, PERM-18): Confirm Return of Funds, Update Request and Update Routing belong to FEATURE_MPA too.
  { method: 'POST', path: /^\/payment-requests\/PA-\d{8}-\d{8}\/actions$/, groups: ['FEATURE_MPA'] },
  // ST-020 (FR-MPA-11): the Confirm Return of Funds pop-ups (GET shows them, POST submits them) belong to FEATURE_MPA.
  { method: 'GET', path: /^\/payment-requests\/PA-\d{8}-\d{8}\/confirm-return-of-funds$/, groups: ['FEATURE_MPA'] },
  { method: 'POST', path: /^\/payment-requests\/PA-\d{8}-\d{8}\/confirm-return-of-funds$/, groups: ['FEATURE_MPA'] },
  // ST-014 (FR-MPA-06): the Update Request pop-up (GET shows it, POST saves it) belongs to FEATURE_MPA.
  { method: 'GET', path: /^\/payment-requests\/PA-\d{8}-\d{8}\/update-request$/, groups: ['FEATURE_MPA'] },
  { method: 'POST', path: /^\/payment-requests\/PA-\d{8}-\d{8}\/update-request$/, groups: ['FEATURE_MPA'] },
  // ST-016 (FR-MPA-08): the Approve pop-ups (GET shows them, POST saves the Update Request step or records the approval)
  // belong to FEATURE_MPA.
  { method: 'GET', path: /^\/payment-requests\/PA-\d{8}-\d{8}\/approve$/, groups: ['FEATURE_MPA'] },
  { method: 'POST', path: /^\/payment-requests\/PA-\d{8}-\d{8}\/approve$/, groups: ['FEATURE_MPA'] },
  // ST-018 (FR-MPA-09): the Reject pop-ups (GET shows them, POST saves the Update Request step, the reason or the rejection)
  // belong to FEATURE_MPA.
  { method: 'GET', path: /^\/payment-requests\/PA-\d{8}-\d{8}\/reject$/, groups: ['FEATURE_MPA'] },
  { method: 'POST', path: /^\/payment-requests\/PA-\d{8}-\d{8}\/reject$/, groups: ['FEATURE_MPA'] },
  // ST-019 (FR-MPA-10): the Confirm Cancellation pop-up (GET shows it, POST records the cancellation) belongs to FEATURE_MPA.
  { method: 'GET', path: /^\/payment-requests\/PA-\d{8}-\d{8}\/cancel$/, groups: ['FEATURE_MPA'] },
  { method: 'POST', path: /^\/payment-requests\/PA-\d{8}-\d{8}\/cancel$/, groups: ['FEATURE_MPA'] },
  // ST-015 (FR-MPA-07): the Update Routing Info pop-up (GET shows it, POST steps through it and saves) belongs to FEATURE_MPA.
  { method: 'GET', path: /^\/payment-requests\/PA-\d{8}-\d{8}\/update-routing$/, groups: ['FEATURE_MPA'] },
  { method: 'POST', path: /^\/payment-requests\/PA-\d{8}-\d{8}\/update-routing$/, groups: ['FEATURE_MPA'] },
  // AB#ST-024, criterion 2-3 (PERM-21) / ST-031 (BR-MPA-80): saving the Grant Program Routing form (add, update or remove
  // inboxes) is changeable only by FEATURE_MPA_ROUTING. The Add and Update forms are GET pages, see allowedGroups.
  { method: 'POST', path: /^\/payment-review-inboxes\/save$/, groups: [FEATURE_MPA_ROUTING_GROUP] },
  // AB#ST-013 (FR-ADM-01): creating a user, deactivating or reactivating it and saving its groups are for administrators (USER_MANAGEMENT).
  // AB#ST-026, criterion 1 (PERM-23): the server refuses these POSTs (403 in onRequest) to users outside ADMINISTRATORS / USER_MANAGEMENT.
  { method: 'POST', path: /^\/admin\/users(\/(status|groups))?$/, groups: USER_ADMIN_GROUPS },
  // AB#ST-014 (FR-ADM-02): saving the Settings screen is for administrators.
  // AB#ST-027, criterion 1 (PERM-24): changing settings is allowed for ADMINISTRATORS only (ACTION_ADMIN_GROUPS).
  { method: 'POST', path: /^\/admin\/settings$/, groups: ACTION_ADMIN_GROUPS },
  // AB#ST-015, criterion 2 (FR-ADM-03): turning an email template on or off is for administrators.
  { method: 'POST', path: /^\/admin\/email-templates$/, groups: USER_ADMIN_GROUPS },
  // AB#ST-016, criterion 2 (FR-ADM-04): re-running a nightly job from the Data load monitor is for administrators.
  // AB#ST-027, criterion 1 (PERM-24): re-running a job is allowed for ADMINISTRATORS only (ACTION_ADMIN_GROUPS).
  { method: 'POST', path: /^\/admin\/data-load\/rerun$/, groups: ACTION_ADMIN_GROUPS },
  // AB#ST-054, criterion 1 (TR-JOB-07): turning a job on or off from the Data load monitor is allowed for ADMINISTRATORS only.
  { method: 'POST', path: /^\/admin\/data-load\/switch$/, groups: ACTION_ADMIN_GROUPS },
  // AB#PAM-10, criterion 5: running a simulated PMS email is allowed for ADMINISTRATORS only (and refused in Production by the handler).
  { method: 'POST', path: /^\/admin\/simulate-email$/, groups: ACTION_ADMIN_GROUPS },
];

// ST-012 (FR-MPA-04) and the assignment emails (ST-008 PF-02): a Payment Request Detail path carries either the
// numeric database ID or the Request ID (PA-NNNNNNNN-YYYYMMDD, the "View this request" link of the email).
const PAYMENT_REQUEST_DETAIL_PATH = /^\/payment-requests\/(\d+|PA-\d{8}-\d{8})$/;

function allowedGroups(method: string, pathname: string, search = ''): string[] {
  const isRead = method === 'GET' || method === 'HEAD';
  // AB#ST-002, criterion 1 (PERM-01): the Payment Requests Queue page, every query on it (tab, filter, sort, paging) and its
  // export are limited to FEATURE_MPA. A signed-in user outside that group is refused (403), not shown an empty queue.
  if (isRead && (pathname === '/payment-requests/export' || pathname === '/payment-requests')) return ['FEATURE_MPA'];
  // AB#ST-001 (FR-MGT-01, criterion 1): Alert Metrics is shown only to OGM Tech users (not ALL_USERS).
  if (isRead && pathname === '/alert-metrics') return [OGM_TECH_GROUP];
  // AB#ST-021, criteria 1-2 (PERM-05): the Management pages (Grant Programs, Program Offices, Portfolios, User Logins) are
  // OGM_TECH_USERS only; the server refuses other users (403 from the check in onRequest) even when requested directly.
  if (isRead && (pathname === '/grant-programs' || pathname === '/program-offices' || pathname === '/portfolios' || pathname === '/user-logins')) {
    return [OGM_TECH_GROUP];
  }
  // AB#ST-002, criterion 1 (FR-MGT-02): User Metrics is for administrators only (read-only page).
  if (isRead && pathname === '/user-metrics') return USER_METRICS_GROUPS;
  // AB#ST-013, criterion 1 (FR-ADM-01): User Administration is for administrators (read-only page here; changes are in ACTION_POLICY).
  if (isRead && pathname === '/admin/users') return USER_ADMIN_GROUPS;
  // AB#ST-014, criterion 1 (FR-ADM-02): Settings is for administrators (read-only page here; changes are in ACTION_POLICY).
  if (isRead && pathname === '/admin/settings') return USER_ADMIN_GROUPS;
  // AB#ST-015, criterion 1 (FR-ADM-03): Email templates is for administrators (read-only page here; the on/off change is in ACTION_POLICY).
  if (isRead && pathname === '/admin/email-templates') return USER_ADMIN_GROUPS;
  // AB#ST-016, criterion 1 (FR-ADM-04): the Data load monitor is for administrators (read-only page here; the re-run is in ACTION_POLICY).
  if (isRead && pathname === '/admin/data-load') return USER_ADMIN_GROUPS;
  // AB#PAM-10, criterion 5: the Simulate PMS email page is for administrators only (ADMINISTRATORS); its POST is in ACTION_POLICY.
  if (isRead && pathname === '/admin/simulate-email') return ACTION_ADMIN_GROUPS;
  // AB#ST-007, criterion 3 (PERM-08, FR-MGT-07): Combined Metrics is visible to the metrics feature groups; the server refuses
  // every other user (403 from the check in onRequest).
  if (isRead && pathname === '/combined-metrics') return COMBINED_METRICS_GROUPS;
  // AB#ST-024, criteria 1-3 (PERM-09): Payment Review Inboxes is viewable by OGM_TECH_USERS (and FEATURE_MPA_ROUTING, which
  // reaches the forms from it). The Add and Update forms (?add=1, ?edit=) are changes, so they belong to FEATURE_MPA_ROUTING only.
  if (isRead && pathname === '/payment-review-inboxes') {
    const q = new URLSearchParams(search);
    return q.has('add') || q.has('edit') ? [FEATURE_MPA_ROUTING_GROUP] : PAYMENT_REVIEW_INBOX_VIEW_GROUPS;
  }
  if (isRead && pathname === '/payment-review-inboxes/add') return [FEATURE_MPA_ROUTING_GROUP];
  // ST-012: Payment Request Detail belongs to FEATURE_MPA as well.
  if ((method === 'GET' || method === 'HEAD') && PAYMENT_REQUEST_DETAIL_PATH.test(pathname)) return ['FEATURE_MPA'];
  if ((method === 'GET' || method === 'HEAD') && ALL_USERS_PAGES.some((p) => p.test(pathname))) {
    return ['ALL_USERS'];
  }
  const rule = ACTION_POLICY.find((r) => r.method === method && r.path.test(pathname));
  return rule ? rule.groups : [];
}

const escHtml =(s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// CSRF (AB#ST-020): a POST must come from this site (Origin/Referer host matches, or Sec-Fetch-Site says same-origin).
function isSameSiteRequest(req: http.IncomingMessage): boolean {
  const src = [req.headers.origin, req.headers.referer].find((v) => typeof v === 'string' && v !== '') as string | undefined;
  if (!src) return req.headers['sec-fetch-site'] === 'same-origin';
  try {
    return new URL(src).host.toLowerCase() === String(req.headers.host ?? '').toLowerCase();
  } catch {
    return false;
  }
}

// AB#ST-007, criterion 2 (NFR-SEC-08, CSRF): one CSRF token per signed-in user, an HMAC of the user's email under a secret that is
// generated when the server starts (no secret in code or configuration). A token from another site cannot be read, so it cannot be
// sent. Assumption: a server restart or a second server instance issues different tokens, so an open form must be submitted again.
const CSRF_SECRET = randomBytes(32);
const CSRF_FIELD = '_csrf';
const CSRF_HEADER = 'x-csrf-token';
function csrfTokenFor(email: string): string {
  return createHmac('sha256', CSRF_SECRET).update(sessionKey(email)).digest('hex');
}

// AB#ST-007, criterion 2: true only when the request carries the signed-in user's token (header from fetch, or _csrf field from a form).
async function hasValidCsrfToken(req: http.IncomingMessage): Promise<boolean> {
  const user = currentUser(req);
  if (!user) return false;
  const header = req.headers[CSRF_HEADER];
  const fromHeader = Array.isArray(header) ? header[0] : header;
  let given: string | undefined = typeof fromHeader === 'string' && fromHeader !== '' ? fromHeader : undefined;
  if (given === undefined) {
    try {
      given = (await readBody(req, BODY_READ_LIMIT)).get(CSRF_FIELD) ?? undefined;
    } catch {
      return false;
    }
  }
  if (given === undefined || given === '') return false;
  const expected = Buffer.from(csrfTokenFor(user.email));
  const actual = Buffer.from(given);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// The request body is read once and kept, so the CSRF gate and the route handler both see it.
const BODY_READ_LIMIT = 20_000;
const rawBodies = new WeakMap<http.IncomingMessage, Promise<string>>();
function rawBody(req: http.IncomingMessage): Promise<string> {
  let body = rawBodies.get(req);
  if (body === undefined) {
    body = new Promise<string>((resolve, reject) => {
      let data = '';
      req.on('data', (chunk) => {
        data += chunk;
        if (data.length > BODY_READ_LIMIT) {
          reject(new Error('too large'));
          req.destroy();
        }
      });
      req.on('end', () => resolve(data));
      req.on('error', reject);
    });
    rawBodies.set(req, body);
  }
  return body;
}

function readBody(req: http.IncomingMessage, limit = 10_000): Promise<URLSearchParams> {
  return rawBody(req).then((data) => {
    if (data.length > limit) throw new Error('too large');
    return new URLSearchParams(data);
  });
}

// AB#ST-012, FR-GRID-02 (criteria 1-4): the repeated values of one filter parameter, blanks dropped and capped.
function multiParam(p: URLSearchParams, k: string): string[] {
  return p
    .getAll(k)
    .map((v) => v.slice(0, 100))
    .filter((v) => v.trim() !== '')
    .slice(0, 100);
}

// AB#ST-012, criteria 1-4: the Filters of the Grants pages. Values inside one filter combine with OR, different filters
// with AND (applied in the store). Grants Status starts with the page defaults until a status parameter is sent (the
// Filters form always sends one), so the defaults come back only on a fresh open or Clear Filters.
function grantFiltersFrom(p: URLSearchParams): { filters: GrantFilters; keyword: string } {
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
function grantAlertsByGrant(store: ContactStore): Map<number, string[]> {
  const byGrant = new Map<number, string[]>();
  for (const a of store.listActiveGrantAlerts()) {
    const list = byGrant.get(a.grantId) ?? [];
    if (!list.includes(a.alert)) list.push(a.alert);
    byGrant.set(a.grantId, list);
  }
  return byGrant;
}

// AB#ST-012, criterion 1: the distinct non-blank values, sorted (the choices of a multi-select).
function distinctSorted(values: string[]): string[] {
  return [...new Set(values.map((v) => v.trim()).filter((v) => v !== ''))].sort((a, b) => a.localeCompare(b));
}

// AB#ST-012, FR-GRID-02: the choices of each Grants filter, from the not-closed grants.
function grantFilterOptions(store: ContactStore): Record<string, string[]> {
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
function paymentRequestAlertCardsFor(store: ContactStore, grantId: number): PaymentRequestAlertCardItem[] {
  return store.listGrantPaymentRequestAlertCards(grantId, new Date()).map((r) => ({
    alert: r.tag,
    requestId: r.requestNumber,
    href: paymentRequestDetailHref(r.id),
  }));
}

// AB#ST-009, criteria 1-4 (FR-GRT-02, BR-GEN-09): the obligation bucket of each grant, from its current budget period.
// The lookup reads each grant once; a grant with no recorded budget period has no bucket (null).
function obligationBucketLookup(store: ContactStore, now: Date): (grantId: number) => ObligationKey | null {
  const cache = new Map<number, ObligationKey | null>();
  return (grantId) => {
    if (!cache.has(grantId)) {
      const g = store.getGrant(grantId);
      cache.set(grantId, g ? obligationBucket(g.currentBudgetStart, g.currentBudgetEnd, now) : null);
    }
    return cache.get(grantId) ?? null;
  };
}

// AB#ST-012, FR-GRID-02: the choices of each Recipients filter.
function recipientFilterOptions(store: ContactStore): Record<string, string[]> {
  const grants = store.listGrants();
  return {
    recipient: distinctSorted(store.listRecipients().map((r) => r.name)),
    portfolio: distinctSorted(store.listGrantPortfolios()),
    region: distinctSorted(grants.map((g) => g.region)),
    grantProgram: distinctSorted(grants.map((g) => g.grantProgram)),
    programOffice: distinctSorted(grants.map((g) => g.programOffice)),
    // AB#ST-012, FR-GRID-02: State/Territory and Business Type choices of the not-closed grants.
    recipientState: distinctSorted(store.listGrantFilterValues('recipientState')),
    businessType: distinctSorted(store.listGrantFilterValues('businessType')),
  };
}

// AB#ST-001, FR-RPT-01: the Assignment Alerts filters of a request (repeated parameters, see multiParam). The Alert filter is
// pre-set to the report's alerts when the request has no Alert parameter (or only blank ones).
function assignmentAlertFiltersFrom(p: URLSearchParams): AssignmentAlertFilters {
  const alert = multiParam(p, 'alert');
  return {
    // AB#P-10, criterion 2 (FR-GRID-01): the keyword search.
    q: (p.get('q') ?? '').slice(0, 100),
    region: multiParam(p, 'region'),
    grantProgram: multiParam(p, 'grantProgram'),
    programOffice: multiParam(p, 'programOffice'),
    recipient: multiParam(p, 'recipient'),
    gsModule: multiParam(p, 'gsModule'),
    gms: multiParam(p, 'gms'),
    gmo: multiParam(p, 'gmo'),
    po: multiParam(p, 'po'),
    pao: multiParam(p, 'pao'),
    alert: alert.length > 0 ? alert : [...ASSIGNMENT_ALERT_TYPES],
  };
}

// AB#ST-001, FR-RPT-01: the choices of each Assignment Alerts filter, from the grants of the tab.
function assignmentAlertOptions(grants: AssignmentAlertGrant[]): Record<string, string[]> {
  const values = (pick: (g: AssignmentAlertGrant) => string[]) => distinctSorted(grants.flatMap(pick));
  return {
    region: values((g) => [g.region]),
    grantProgram: values((g) => [g.grantProgram]),
    programOffice: values((g) => [g.programOffice]),
    recipient: values((g) => [g.recipient]),
    gsModule: values((g) => [g.gsModule]),
    gms: values((g) => g.people.GMS),
    gmo: values((g) => g.people.GMO),
    po: values((g) => g.people.PO),
    pao: values((g) => g.people.PAO),
    alert: [...ASSIGNMENT_ALERT_TYPES],
  };
}

// AB#ST-024, FR-REC-02: the Recipients grid filters of a request (repeated parameters, see multiParam).
// AB#PAM-10, criterion 1: the ALERT filter starts empty when the request has no Alert value (the default is not applied);
// the Alert filter is cleared by Clear Filters or by its clear icon.
function recipientGridFiltersFrom(p: URLSearchParams): RecipientGridFilters {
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

// AB#PAM-10, round 4 (FR-REC-02): one Recipients grid row from a grouped recipient read in SQL: the display name (the MSG-08 text
// for a UEI without a name), the days to the UEI expiration and the alert text (alphabetical, comma-separated).
function recipientGridRowOf(g: RecipientGridGroup, today: string): RecipientGridRow {
  return {
    name: recipientGridName(g.name, g.uei),
    named: g.name !== '',
    recipientState: g.recipientState,
    businessType: g.businessType,
    activeGrants: g.activeGrants,
    closedGrants: g.closedGrants,
    uei: g.uei,
    daysFromExpiration: daysFromExpiration(g.expiration, today),
    alert: [...g.alerts].sort((a, b) => a.localeCompare(b)).join(', '),
  };
}

// AB#PAM-10, round 4 (FR-REC-02): the choices of each Recipients grid filter, read in SQL (distinct values, sorted here).
function recipientGridChoices(store: ContactStore): Record<string, string[]> {
  return Object.fromEntries(Object.entries(store.listRecipientGridChoices()).map(([k, list]) => [k, distinctSorted(list)]));
}

// AB#ST-024, FR-REC-02: the choices of each Recipients grid filter, from every grant (closed grants included).
function recipientGridOptions(grants: RecipientGridGrant[]): Record<string, string[]> {
  const values = (pick: (g: RecipientGridGrant) => string[]) => distinctSorted(grants.flatMap(pick));
  return {
    portfolio: values((g) => [g.portfolio]),
    region: values((g) => [g.region]),
    grantProgram: values((g) => [g.grantProgram]),
    programOffice: values((g) => [g.programOffice]),
    recipientState: values((g) => [g.recipientState]),
    businessType: values((g) => [g.businessType]),
    alert: values((g) => g.alerts),
  };
}

// AB#ST-015, AC2/AC3 (FR-GRID-05): the grid props for the signed-in user: the saved columns of this grid (the defaults when
// none is saved), the Portfolio values, and the open column checklist (?columns=edit, with ?pick= and ?colsError=1).
// gridId is the grid's PAM_USER_GRID_PREFERENCE id (GRANT_GRID_ID for the Grants grid).
function gridColumnProps(store: ContactStore, req: http.IncomingMessage, url: URL, gridId: string = GRANT_GRID_ID) {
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
function savedFiltersFor(store: ContactStore, req: http.IncomingMessage) {
  const user = currentUser(req);
  return user ? store.listSavedFilters(user.email) : [];
}

// AB#ST-017, criterion 7 (FR-FLT-05): the grid preference id of the Financial Summary's saved choice (Active or All), kept per user.
const FINANCIAL_SUMMARY_GRID_ID = 'grant-financial-summary';

// AB#ST-017, criterion 7: the Financial Summary choice the signed-in user saved; Active when none is saved.
function savedFinancialFilterFor(store: ContactStore, req: http.IncomingMessage): FinancialFilter {
  const user = currentUser(req);
  if (!user) return 'active';
  const saved = store.getGridColumns(user.email, FINANCIAL_SUMMARY_GRID_ID);
  return parseFinancialFilter(saved?.[0]);
}

// AB#ST-022, FR-FLT-04: the saved filter id of a form field or query parameter; undefined when it is not a whole number.
function savedFilterIdFrom(raw: string | null): number | undefined {
  return raw !== null && /^\d{1,10}$/.test(raw) ? Number(raw) : undefined;
}

// AB#ST-021, criterion 1 (FR-FLT-03): opening a Grants page (a request with no query) applies the signed-in user's default
// saved filter. Returns the location of the same page with the filter applied, or undefined when there is nothing to apply.
// Pages that already carry a query (filters, paging, a selected grant) are shown as requested. The Clear Filters link
// (clear=1) is an explicit reset: it bypasses the default so the saved filter is really cleared.
function defaultSavedFilterLocation(store: ContactStore, req: http.IncomingMessage, url: URL): string | undefined {
  if (url.search !== '' || url.searchParams.has('clear')) return undefined;
  const user = currentUser(req);
  if (!user) return undefined;
  const defaultFilter = store.defaultSavedFilter(user.email);
  if (defaultFilter === undefined) return undefined;
  return `${url.pathname}${savedFilterQuery(defaultFilter.filters)}`;
}

// AB#ST-025, criteria 1-3 (FR-EXP-01): the .xlsx attachment of a grid export, named [Grid name]_YYYY-MM-DD.xlsx.
function sendWorkbook(res: http.ServerResponse, gridName: string, rows: XlsxCell[][], now: Date = new Date()): void {
  const file = buildXlsx(gridName, rows, now);
  res.writeHead(200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename="${exportFileName(gridName, now.toISOString().slice(0, 10))}"`,
    'Content-Length': String(file.length),
  });
  res.end(file);
}

// AB#ST-025, criterion 4 (pam.export.maxRows): the message shown instead of a file when more rows match than the limit.
function exportTooLargePage(maxRows: number, backHref: string): string {
  return htmlPage(
    'Export not available',
    `<main><h1>Export not available</h1><p role="alert">This export has more than ${maxRows} rows. Narrow the filters and export again.</p>` +
      `<p><a href="${escHtml(backHref)}">Back</a></p></main>`,
    backHref.split('?')[0]
  );
}

// AB#P-10, criterion 1 (FR-EXP-01): the Excel export link of a report. It keeps the tab, search and filters of the page, but not the
// page number and size (the export holds every row that matches).
function reportExportHref(url: URL): string {
  const p = new URLSearchParams(url.searchParams);
  p.delete('page');
  p.delete('size');
  const qs = p.toString();
  return `${url.pathname}/export${qs === '' ? '' : `?${qs}`}`;
}

// AB#P-10, criterion 1 (FR-EXP-01): the report page an export was requested from (for the "too many rows" message's Back link).
function reportPageHref(url: URL): string {
  return `${url.pathname.replace(/\/export$/, '')}${url.search}`;
}

// AB#P-10, criterion 1 (FR-EXP-01): the Excel file of a report export. The table holds the header row and every row that matches the
// report's search, filters and tab. A result above pam.export.maxRows is refused (as on the other grids), never cut short.
function sendReportExport(res: http.ServerResponse, gridName: string, table: XlsxCell[][], backHref: string): void {
  const maxRows = readExportMaxRows();
  if (table.length - 1 > maxRows) {
    res.writeHead(422, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(exportTooLargePage(maxRows, backHref));
    return;
  }
  sendWorkbook(res, gridName, table);
}

// AB#ST-025, criterion 1: an empty value of a grid export shows the en dash, as on the screen.
function textOrDash(value: string | undefined): string {
  return (value ?? '').trim() === '' ? EMPTY_VALUE : (value ?? '');
}

// AB#ST-010, FR-GEN-09 / AB#ST-025, criterion 1: the record pages whose Related Grants can be exported (page path -> record kind).
const RECORD_KINDS = new Map<string, GroupRecordKind>([
  ['grant-programs', 'grantProgram'],
  ['program-offices', 'programOffice'],
  ['portfolios', 'portfolio'],
]);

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

// AB#PAM-10, round 4 (performance): the assignments of the grants on the page shown, by grant id (not the whole assignment table).
function assignmentsOfGrants(store: ContactStore, grantIds: number[]): Map<number, Assignment[]> {
  return new Map(grantIds.map((id) => [id, store.listAssignments(id)] as [number, Assignment[]]));
}

// The By Contact filters and scope of a request (the same rules as the grid).
function contactFiltersFrom(p: URLSearchParams): { filters: ContactFilters; scope: 'active' | 'all' } {
  const q = (k: string) => (p.get(k) ?? '').slice(0, 100);
  return {
    filters: {
      portfolio: q('portfolio'),
      region: q('region'),
      grantProgram: q('grantProgram'),
      programOffice: q('programOffice'),
      contactType: q('contactType'),
      recipient: q('recipient'),
      organization: q('organization'),
      source: q('source'),
    },
    scope: p.get('scope') === 'all' ? 'all' : 'active',
  };
}

// AB#ST-016, criteria 1-3 (FR-GDP-05): the Grant Detail right rail of a grant: its active alerts, its recipient's State and
// UEI, and the latest history events (newest first).
function grantRailData(store: ContactStore, grant: GrantRow): GrantRailData {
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
function grantContactsViewFor(store: ContactStore, grant: GrantRow, url: URL): GrantContactsView {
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
const GRANT_VIEW_RENDERERS: GrantViewRenderers = {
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

// AB#ST-001, FR-MGT-01 (criteria 1-3) and AB#ST-007 (FR-MGT-07): the Alert Metrics view for a request (its filters, paging and
// 6-month series). Shared by /alert-metrics and the Alert part of /combined-metrics.
function alertMetricsProps(store: ContactStore, url: URL) {
  const range = alertMetricRange();
  const filters = alertMetricFiltersFrom(url.searchParams);
  const allRows = readAlertMetricRows(store.path, range);
  const rows = filterAlertMetricRows(allRows, filters);
  const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
  return {
    rows: rows.slice(paging.win.start, paging.win.end),
    total: rows.length,
    filters,
    options: alertMetricOptions(allRows),
    // AB#ST-001, criterion 1: the chart has a line for every alert type, including those with no rows in the window.
    series: alertMetricSeries(allRows, range.days, alertMetricTypeNames()),
    days: range.days,
    paging,
    path: url.pathname,
  };
}

// AB#ST-002, criteria 1-2 and AB#ST-007, criterion 1 (FR-MGT-07): the User Metrics view for a request (its tab and filters). Shared
// by /user-metrics and the User part of /combined-metrics; the links and forms of the view keep the page path.
function userMetricsProps(url: URL, data: ReturnType<typeof readUserMetrics>, path: string) {
  return {
    data,
    tab: parseUserMetricsTab(url.searchParams.get('tab')),
    path,
    // AB#ST-003, criteria 1-2: the User Accounts grid's Status filter (default Active) and Username search.
    accountFilters: userAccountFiltersFrom(url.searchParams),
    // AB#ST-004, criteria 1-2: the User Account metrics grid's Date, Category and Sub-Category filters.
    metricFilters: userAccountMetricFiltersFrom(url.searchParams),
    // AB#ST-005, criteria 2-3: the User Activity grid's filters and search.
    activityFilters: userActivityFiltersFrom(url.searchParams),
    // AB#ST-006, criteria 1-2 (FR-MGT-06): the User Logins grid's Timestamp, Username and Status filters (default Succeeded).
    loginFilters: userLoginFiltersFrom(url.searchParams),
  };
}

export function createServer(
  store: ContactStore,
  mailer: Mailer = smtpMailer,
  upstream: UpstreamClient = unconfiguredUpstreamClient
): http.Server {
  // AB#ST-031, criterion 2: a failed email is logged and alerts the support team (the send still fails for the caller).
  mailer = withEmailFailureAlerts(mailer);
  const onRequest = async (req: http.IncomingMessage, res: http.ServerResponse): Promise<void> => {
    const send = (status: number, body: string, headers: Record<string, string> = {}) => {
      res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', ...headers });
      res.end(body);
    };
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');

      // Shared stylesheet used by every page.
      if (req.method === 'GET' && url.pathname === '/pam.css') {
        return send(200, PAM_CSS, { 'Content-Type': 'text/css; charset=utf-8' });
      }

      // AB#ST-031, criterion 1 (NFR-MNT-03): the health check endpoint. Platform probes call it without signing in. It shows
      // only the application status, the database check and the uptime (503 when the database cannot be reached).
      if (req.method === 'GET' && url.pathname === '/health') {
        const report = healthReport(store.path);
        res.writeHead(report.status === 'ok' ? 200 : 503, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(JSON.stringify(report));
        return;
      }

      // ST-018 AC1/AC2: server-side group check for every page and action (hiding UI is not enough).
      // Fails closed: a trusted identity is always required (pages and actions alike), and the
      // caller must belong to a group the route's policy allows.
      // ST-001 AC1-AC3: sign-in return point and sign-out. Both are reached without a PAM page check.
      // /sign-in is where SSO returns the user; it records the outcome and then sends the user to the page asked for.
      if (req.method === 'GET' && url.pathname === '/sign-in') {
        const next = safeReturnPath(url.searchParams.get('next'));
        const user = currentUser(req);
        // AC3: every failed SSO outcome is recorded before the failure page is shown: SSO returns with an error, or returns
        // without a trusted identity.
        if (url.searchParams.has('error') || !user) {
          recordSignInEvent(store.path, 'sign_in', 'failed', user?.email ?? '');
          return send(401, signInFailedPage(next));
        }
        // AC2: signed in without an active PAM account (missing or deactivated) shows the "no access" page.
        // AB#ST-002, criterion 1 (BR-MET-02): the account and its license groups are recorded at each sign-in, for User Metrics.
        const active = hasActivePamAccount(req);
        recordUserAccount(store.path, user.email, [...currentGroups(req)], active);
        // AB#ST-003, criteria 1-4: the sign-in creates the session row when it is missing (touchSession), then starts it afresh.
        const newSession = touchSession(store.path, sessionKey(user.email), user.email) === undefined;
        if (!active) {
          recordSignInOutcome(store.path, user.email, 'no_access', newSession);
          return send(403, noAccessPage(readSupportMailbox()));
        }
        recordSignInOutcome(store.path, user.email, 'success', newSession);
        // AB#ST-003, criterion 1: a new sign-in starts a new idle session.
        startSession(store.path, sessionKey(user.email), user.email);
        return send(303, '', { Location: next });
      }

      if (req.method === 'GET' && url.pathname === '/sign-out') {
        const user = currentUser(req);
        recordSignInEvent(store.path, 'sign_out', 'success', user?.email ?? '');
        // AB#ST-003, criteria 1-4 / AB#FIX-08, criterion 3: sign-out ends the session row. The next request with a valid sign-in
        // starts a new session (and, with Azure sign-in, its sign-in is recorded again). /sign-out skips the idle check, so the
        // redirect from an idle sign-out cannot loop back here.
        if (user) endSession(store.path, sessionKey(user.email));
        // AB#FIX-08, criterion 5: with Azure sign-in on, sign out through the Container Apps sign-out address.
        if (isAzureAuthOn()) return send(303, '', { Location: '/.auth/logout?post_logout_redirect_uri=/' });
        const logoutUrl = readSsoLogoutUrl();
        if (logoutUrl !== '') return send(303, '', { Location: logoutUrl });
        return send(200, htmlPage('Signed out', '<main><h1>You have signed out.</h1></main>', ''));
      }

      // ST-018 AC1/AC2: server-side group check for every page and action (hiding UI is not enough).
      // Fails closed: a trusted identity is always required (pages and actions alike), and the
      // caller must belong to a group the route's policy allows.
      {
        const user = currentUser(req);
        if (!user) {
          // ST-001 AC1: an unauthenticated page request goes to SSO (configured with PAM_SSO_LOGIN_URL); SSO returns the
          // user to /sign-in, which sends them on to the page asked for. Other methods are refused.
          const loginUrl = readSsoLoginUrl();
          if (loginUrl !== '' && (req.method === 'GET' || req.method === 'HEAD')) {
            return send(302, '', { Location: ssoRedirectLocation(loginUrl, url.pathname + url.search) });
          }
          return send(401, 'Sign in required.');
        }
        const groups = currentGroups(req);
        // AB#ST-003, criteria 1-4 (NFR-SEC-03): the session row is created when missing and its last activity is updated. previous is
        // the last activity before this request (undefined for a new session).
        const now = Date.now();
        const previous = touchSession(store.path, sessionKey(user.email), user.email, now);
        // AB#ST-003, criteria 1-2 (NFR-SEC-03): a session idle for 15 minutes ends here. The session row is removed, so the next
        // request with a valid sign-in starts a new session. A page request goes to /sign-out (which records the sign-out); any
        // other request is refused. This check does not depend on the browser script.
        if (previous !== undefined && now - previous >= SESSION_IDLE_MS) {
          endSession(store.path, sessionKey(user.email));
          if (req.method === 'GET' || req.method === 'HEAD') return send(302, '', { Location: '/sign-out' });
          return send(401, 'Your session has ended. Sign in again.');
        }
        // AB#FIX-08, criterion 3: an Azure user who reaches a protected page directly has signed in too, so the sign-in is recorded
        // here (once per session, see recordSignInOutcome).
        if (isAzureAuthOn()) {
          recordSignInOutcome(store.path, user.email, hasActivePamAccount(req) ? 'success' : 'no_access', previous === undefined);
        }
        // ST-001 AC2: a signed-in user without an active PAM account gets the "no access" page.
        if (!hasActivePamAccount(req)) return send(403, noAccessPage(readSupportMailbox()));
        const allowed = allowedGroups(req.method ?? 'GET', url.pathname, url.search);
        // AB#ST-002, criterion 2 (NFR-SEC-02): ALL_USERS in a policy admits every active signed-in user, whatever their groups.
        // Any other entry needs that group.
        if (!allowed.some((g) => g === 'ALL_USERS' || groups.has(g))) return send(403, 'Forbidden');
        // AB#ST-002, criterion 2 (FR-MGT-05): each page a signed-in user opens is recorded as a page visit (a record page as a
        // record visit) for User Metrics. Exports have their own activity event and are not counted as page visits.
        if (req.method === 'GET' && !url.pathname.endsWith('/export')) {
          recordUserActivity(store.path, isRecordPagePath(url.pathname) ? 'record_visit' : 'page_visit', url.pathname, user.email);
        }
      }

      // AB#ST-007, criterion 2 (NFR-SEC-08, CSRF): every state-changing request (POST, PUT, PATCH, DELETE) must come from this
      // site (same-site Origin/Referer, or Sec-Fetch-Site same-origin) AND carry the signed-in user's CSRF token (csrfTokenFor).
      // Any other request is rejected before its handler runs, so a route without its own check cannot be forged from another site.
      if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method ?? 'GET')) {
        if (!isSameSiteRequest(req) || !(await hasValidCsrfToken(req))) return send(403, 'Forbidden');
      }

      // AB#ST-003, criteria 1-2 (NFR-SEC-03): the browser's activity report. The gate above has already counted it as activity.
      if (req.method === 'POST' && url.pathname === '/session/keep-alive') {
        if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
        return send(204, '');
      }

      // AB#ST-013 (FR-ADM-01): User Administration (ADMINISTRATORS, see allowedGroups and ACTION_POLICY). Every change is recorded
      // in pam_user_management_event by userAdmin.ts (criterion 5). Each POST checks the same-site rule (CSRF) first.
      if (req.method === 'GET' && url.pathname === '/admin/users') {
        return send(
          200,
          userAdminPage(store.path, {
            selected: url.searchParams.get('user') ?? undefined,
            notice: url.searchParams.get('notice') ?? undefined,
          })
        );
      }

      // AB#ST-013, criterion 1: creates a user (lowercase email as username, names in proper case, Basic or Administrator).
      if (req.method === 'POST' && url.pathname === '/admin/users') {
        if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
        const form = await readBody(req);
        const values = {
          email: form.get('email') ?? '',
          firstName: form.get('firstName') ?? '',
          lastName: form.get('lastName') ?? '',
          userType: form.get('userType') ?? '',
        };
        try {
          const username = createUser(store.path, values, new Date());
          return send(303, '', { Location: `/admin/users?user=${encodeURIComponent(username)}&notice=created` });
        } catch (e) {
          if (!(e instanceof UserAdminError)) throw e;
          return send(e.httpStatus, userAdminPage(store.path, { error: e.message, errorField: e.field, values }));
        }
      }

      // AB#ST-013, criteria 2 and 5: deactivates or reactivates the user.
      if (req.method === 'POST' && url.pathname === '/admin/users/status') {
        if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
        const form = await readBody(req);
        const action = form.get('action');
        if (action !== 'deactivate' && action !== 'reactivate') return send(400, 'Bad request');
        const username = normalizeEmail(form.get('email') ?? '');
        try {
          setUserStatus(store.path, username, action === 'deactivate' ? 'inactive' : 'active', new Date());
        } catch (e) {
          if (!(e instanceof UserAdminError)) throw e;
          return send(e.httpStatus, userAdminPage(store.path, { selected: username, error: e.message, errorField: e.field }));
        }
        const notice = action === 'deactivate' ? 'deactivated' : 'reactivated';
        return send(303, '', { Location: `/admin/users?user=${encodeURIComponent(username)}&notice=${notice}` });
      }

      // AB#ST-013, criteria 3-5: saves the user's role group, portfolio group and feature groups.
      if (req.method === 'POST' && url.pathname === '/admin/users/groups') {
        if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
        const form = await readBody(req);
        const username = normalizeEmail(form.get('email') ?? '');
        try {
          setUserGroups(
            store.path,
            username,
            { role: form.get('role') ?? '', portfolio: form.get('portfolio') ?? '', features: form.getAll('feature') },
            new Date()
          );
        } catch (e) {
          if (!(e instanceof UserAdminError)) throw e;
          return send(e.httpStatus, userAdminPage(store.path, { selected: username, error: e.message, errorField: e.field }));
        }
        return send(303, '', { Location: `/admin/users?user=${encodeURIComponent(username)}&notice=groups` });
      }

      // AB#ST-014, criterion 1 (FR-ADM-02): the Settings screen (switches, mailbox addresses, test lists, thresholds).
      if (req.method === 'GET' && url.pathname === '/admin/settings') {
        return send(200, settingsPage({ notice: url.searchParams.get('notice') === 'saved' ? 'saved' : undefined }));
      }

      // AB#ST-014, criteria 2 and FR-ADM-02 (changes are audited): saves every setting. A refused value keeps the page with its
      // message and nothing is stored; the change is audited by saveSettings with the signed-in user.
      if (req.method === 'POST' && url.pathname === '/admin/settings') {
        const actor = currentUser(req);
        if (!actor) return send(401, 'Sign in required.');
        if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
        const form = await readBody(req, 20_000);
        const submitted: Record<string, string> = Object.fromEntries(
          SETTINGS.map((def) => [def.key, (form.get(def.key) ?? '').slice(0, 2000)])
        );
        const errors = saveSettings(store.path, submitted, actor.email, new Date());
        if (Object.keys(errors).length > 0) return send(400, settingsPage({ values: submitted, errors }));
        return send(303, '', { Location: '/admin/settings?notice=saved' });
      }

      // AB#PAM-10, criteria 2-5 (FR-MPA-01, FR-MPA-13, PF-01, PF-03): the Simulate PMS email test page. ADMINISTRATORS only (allowedGroups
      // and ACTION_POLICY) and refused in Production. A submitted email runs through the normal intake or decision handling, and the
      // page shows the request created (with its status), or why the email was refused.
      if (url.pathname === '/admin/simulate-email' && (req.method === 'GET' || req.method === 'POST')) {
        if (isProductionDeployment()) return send(404, 'Not found');
        const showSimulate = (props: SimulatePmsEmailPageProps, status = 200) =>
          send(
            status,
            htmlPage(
              'Simulate PMS email',
              renderToStaticMarkup(createElement(SimulatePmsEmailPage, props)),
              '/admin/simulate-email',
              `<script>${SIMULATE_SCRIPT}</script>`
            )
          );
        if (req.method === 'GET') {
          return showSimulate({ kind: 'intake', values: { from: '', subject: '', body: '' }, errors: {} });
        }
        if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
        const parsed = parseSimulatedEmail(await readBody(req, 20_000));
        const { input } = parsed;
        if (!input) return showSimulate({ kind: parsed.kind, values: parsed.values, errors: parsed.errors }, 400);
        // The To of the simulated email is this environment's MPA intake address, as the mail transport would deliver it.
        const message: MpaIntakeMessage = {
          from: input.from,
          to: [readMpaIntakeSettings(process.env).intakeAddress],
          subject: input.subject,
          textBody: input.body,
          attachments: input.attachment ? [input.attachment] : [],
        };
        let result: SimulationResult;
        try {
          if (input.kind === 'intake') {
            const outcome = await processMpaIntakeMessage(store.path, message, process.env);
            const status =
              outcome.paymentRequestId === null ? '' : (store.getPaymentRequestWorkflow(outcome.paymentRequestId)?.status ?? '');
            result = intakeResultText(outcome, status);
          } else {
            result = decisionResultText(await processMpaDecisionEmail(store.path, message, process.env));
          }
        } catch {
          // The failure details are not shown to the user (and are not logged here: they may hold the email text).
          return showSimulate({ kind: input.kind, values: parsed.values, errors: { form: SIMULATE_FAILED_MESSAGE } }, 500);
        }
        return showSimulate({ kind: input.kind, values: { from: '', subject: '', body: '' }, errors: {}, result });
      }

      // ST-001 AC3 (FR-MGT-06): the User Logins grid, read from the recorded sign-in and sign-out events (ALL_USERS, see ALL_USERS_PAGES).
      if (req.method === 'GET' && url.pathname === '/user-logins') {
        return send(200, userLoginsPage(readSignInEvents(store.path)));
      }

      // AB#ST-022, FR-FLT-04 (criteria 1, 4-5, POP-14): Manage My Filters. ?delete=<id> opens the Delete Filter pop-up.
      if (req.method === 'GET' && url.pathname === '/saved-filters') {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        const saved = store.listSavedFilters(user.email);
        const notice = url.searchParams.get('notice');
        const statusNotice = notice === 'default' ? 'Default saved filter updated.' : notice === 'deleted' ? 'Saved filter deleted.' : '';
        const deleteId = savedFilterIdFrom(url.searchParams.get('delete'));
        const deleting = deleteId === undefined ? undefined : saved.find((f) => f.id === deleteId);
        const page = renderToStaticMarkup(
          createElement(SavedFiltersPage, { filters: saved, notice: statusNotice, deleting })
        );
        return send(200, homeShell('Manage My Filters', page, ''));
      }

      // AB#ST-022, criteria 2-3: the star sets this filter as the only default of the user's filters, or unsets it.
      if (req.method === 'POST' && url.pathname === '/saved-filters/default') {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
        const id = savedFilterIdFrom((await readBody(req)).get('id'));
        if (id === undefined) return send(400, 'Bad request');
        if (!store.toggleSavedFilterDefault(user.email, id)) return send(404, 'Not found');
        return send(303, '', { Location: '/saved-filters?notice=default' });
      }

      // AB#ST-022, criteria 5-6: the Delete Filter pop-up's Delete removes the user's saved filter (Cancel changes nothing).
      if (req.method === 'POST' && url.pathname === '/saved-filters/delete') {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
        const id = savedFilterIdFrom((await readBody(req)).get('id'));
        if (id === undefined) return send(400, 'Bad request');
        if (!store.deleteSavedFilter(user.email, id)) return send(404, 'Not found');
        return send(303, '', { Location: '/saved-filters?notice=deleted' });
      }

      // AB#ST-023, criteria 1-2 (FR-FLT-05): "Save filter" on Grant Detail saves the grid's current filters under a name.
      // returnTo is the Grant Detail page the form was on (/grants/:id with its filters); only that path is accepted, and the
      // filters are read from its query with the same rules as the grid. The redirect returns to that page with the result.
      if (req.method === 'POST' && url.pathname === '/saved-filters/save') {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
        const body = await readBody(req);
        let back: URL;
        try {
          back = new URL((body.get('returnTo') ?? '').slice(0, 2000), 'http://localhost');
        } catch {
          return send(400, 'Bad request');
        }
        // AB#ST-019, FR-FLT-01: the Grants grid (By Grant, /grants, or Grant Detail) is the grid these filters belong to.
        if (!/^\/grants(\/\d+)?$/.test(back.pathname)) return send(400, 'Bad request');
        const params = new URLSearchParams(back.search);
        params.delete('saved');
        params.delete('saveError');
        params.delete('saveFilter');
        const name = (body.get('name') ?? '').trim();
        // AB#ST-019, VAL-22 (AC5, AC6): the name is required and at most 100 characters; the dialog stays open with the message.
        if (name === '' || name.length > 100) {
          params.set('saveError', '1');
          params.set('saveFilter', '1');
        } else if (store.savedFilterNameTaken(user.email, name, GRANTS_SAVED_FILTER_GRID)) {
          // AB#ST-019, AC4 (VAL-22): a name the user already has on this grid is refused with its message.
          params.set('saveError', 'duplicate');
          params.set('saveFilter', '1');
        } else {
          // AB#ST-024, AC1: a completed save stores the filter in PAM_USER_SAVED_FILTER (via addSavedFilter).
          // AB#ST-031, criterion 3: the optional "make default" box makes the saved filter the user's default.
          // AB#ST-019, AC1 / AC3: the filter values, the keyword and the selected tab are stored for this user and grid.
          const makeDefault = body.get('makeDefault') === '1';
          const current = grantFiltersFrom(new URLSearchParams(back.search));
          store.addSavedFilter(user.email, name, current.filters, makeDefault, {
            gridId: GRANTS_SAVED_FILTER_GRID,
            keyword: current.keyword,
            tab: back.searchParams.get('tab') ?? '',
          });
          params.set('saved', '1');
        }
        const qs = params.toString();
        return send(303, '', { Location: `${back.pathname}${qs ? `?${qs}` : ''}` });
      }

      // Home page (AB#ST-028, NFR-USE-06: report wording): grants are limited to those assigned to the signed-in user; payment requests to those whose owner
      // email is theirs (AB#ST-029, criterion 1, PERM-26). Other pages are not limited.
      if (req.method === 'GET' && (url.pathname === '/home' || url.pathname === '/home/export')) {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        const q = (k: string) => (url.searchParams.get(k) ?? '').slice(0, 100);
        const filters: HomeFilters = {
          q: q('q'), portfolio: q('portfolio'), region: q('region'), grantProgram: q('grantProgram'),
          programOffice: q('programOffice'), recipient: q('recipient'), gmo: q('gmo'), budgetEnd: q('budgetEnd'), projectEnd: q('projectEnd'),
          noteTag: q('noteTag'), alert: q('alert'),
        };
        const [col, d] = q('order').split(':');
        const keys: HomeSortKey[] = ['fain', 'alerts', 'recipient', 'portfolio', 'grantProgram', 'programOffice', 'gmo', 'budgetPeriodEnd', 'projectPeriodEnd'];
        // AB#ST-005, AC1 (FR-HOME-05): the default sort of My Assigned Grants is FAIN.
        const sort = (keys as string[]).includes(col) ? (col as HomeSortKey) : 'fain';
        const dir = d === 'desc' ? 'desc' : 'asc';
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
        const sortValue = (g: (typeof all)[number]): string => (sort === 'alerts' ? g.alerts.join(', ') : g[sort]);
        const kw = filters.q.toLowerCase();
        // AB#ST-005, AC3 (FR-HOME-05): the keyword search matches FAIN, Recipient and Grant Program.
        const grants = all
          .filter((g) =>
            (kw === '' || [g.fain, g.recipient, g.grantProgram].some((v) => v.toLowerCase().includes(kw))) &&
            (filters.portfolio === '' || g.portfolio === filters.portfolio) &&
            (filters.region === '' || g.region === filters.region) &&
            (filters.grantProgram === '' || g.grantProgram === filters.grantProgram) &&
            (filters.programOffice === '' || g.programOffice === filters.programOffice) &&
            (filters.recipient === '' || g.recipient === filters.recipient) &&
            (filters.gmo === '' || g.gmo === filters.gmo) &&
            (filters.budgetEnd === '' || g.budgetPeriodEnd === filters.budgetEnd) &&
            (filters.projectEnd === '' || g.projectPeriodEnd === filters.projectEnd) &&
            (filters.noteTag === '' || g.noteTags.includes(filters.noteTag)) &&
            (filters.alert === '' || g.alerts.includes(filters.alert) || (prTagsByFain.get(g.fain)?.has(filters.alert) ?? false)))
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
              g.gmo,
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
        const page = renderToStaticMarkup(
          createElement(HomePage, {
            assignedCount: all.length,
            showPaymentRequests: inPaymentGroup,
            paymentRequests,
            paymentRequestRows: sortOldestFirst(paymentRequests).slice(0, prPageLimit),
            noted: /^\d{1,6}$/.test(url.searchParams.get('noted') ?? '') ? Number(url.searchParams.get('noted')) : undefined,
            noteError: url.searchParams.get('noteError') === '1' ? 'Select at least one grant and enter a note of up to 2000 characters.' : undefined,
            allGrants: all, grants: grants.slice(0, grantPageLimit), grantTotal: grants.length, filters, sort, dir, showNav: false, // homeShell already renders the top nav
            // AB#ST-003, criteria 1-2 (FR-HOME-03, BR-MET-04): Grant Progress counts of the user's grants (not the grid filter), last 30 days.
            grantProgress: store.grantProgressCounts(all.map((g) => g.id)),
            // AB#ST-013, AC4: My Assigned Grants shows one step of rows at first; Load More asks for more (up to 500).
            grantLimit: grantPageLimit,
            // AB#ST-013, AC4: the payment requests panel shows 3 rows at first; Load More asks for more (up to 500).
            paymentRequestLimit: prPageLimit,
            // AB#ST-007, criterion 1 (FR-HOME-07): the user's own recent PAM actions, newest first, with links to their records.
            // Payment request decisions are included only for FEATURE_MPA members (PERM-01).
            myActivity: readMyPamActivity(store.path, user, MY_PAM_ACTIVITY_LIMIT, inPaymentGroup),
          })
        );
        return send(200, homeShell('Home', page, `<script>${HOME_SCRIPT}</script>`));
      }

      // AB#ST-025, criteria 1-4, 6 (FR-EXP-01): the Payment Requests Queue exported to .xlsx. The rows are those of the tab
      // after the filters, in the order the screen shows them; the columns are the screen's columns.
      if (req.method === 'GET' && url.pathname === '/payment-requests/export') {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        const qs = (k: string) => url.searchParams.getAll(k).map((v) => v.slice(0, 100)).filter((v) => v.trim() !== '').slice(0, 100);
        const filters: QueueFilters = {
          portfolio: qs('portfolio'), region: qs('region'), grantProgram: qs('grantProgram'), programOffice: qs('programOffice'),
          recipient: qs('recipient'), gsModule: qs('gsModule'), gms: qs('gms'), gmo: qs('gmo'), alert: qs('alert'),
          decision: qs('decision'), decisionBy: qs('decisionBy'), decisionOn: qs('decisionOn'),
        };
        const nowMs = Date.now();
        // PERM-01: payment-request rows are data of FEATURE_MPA members; the export of an ALL_USERS member has none.
        // AB#ST-029, criterion 2: other pages are not limited to the user's assignments.
        const allRows = currentGroups(req).has('FEATURE_MPA') ? store.listAllPaymentRequestQueue() : [];
        const tab = parseQueueTab(url.searchParams.get('tab')) ?? defaultQueueTab(allRows, filters, nowMs);
        const [orderCol, orderDir] = (url.searchParams.get('order') ?? '').split(':');
        const sort = (QUEUE_SORT_KEYS as readonly string[]).includes(orderCol) ? (orderCol as QueueSortKey) : undefined;
        const matching = sortQueueRows(queueRowsFor(allRows, tab, filters, nowMs), sort, orderDir === 'desc' ? 'desc' : 'asc');
        // AB#ST-025, criterion 4 (pam.export.maxRows): a result over the limit is not exported; the user is asked to narrow it.
        const maxRows = readExportMaxRows();
        if (matching.length > maxRows) return send(422, exportTooLargePage(maxRows, `/payment-requests?tab=${tab}`));
        // AB#ST-025, criterion 6 (FR-MGT-05): every export is recorded as a user activity event.
        recordUserActivity(store.path, 'export', `Payment Requests Queue: ${matching.length} rows (Excel)`, user.email);
        sendWorkbook(res, 'Payment Requests Queue', queueExportTable(matching, tab === 'archive'));
        return;
      }

      // ST-010 (FR-MPA-03): Payment Requests Queue ("See All"); ?id= shows a single request.
      // Tabs (?tab=), filters and the default tab are resolved here; counts are recomputed on every read.
      if (req.method === 'GET' && url.pathname === '/payment-requests') {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        const id = url.searchParams.get('id');
        // AB#ST-012, FR-GRID-02: each filter may repeat its parameter (one per selected value); blanks are dropped and the list is capped.
        const qs = (k: string) => url.searchParams.getAll(k).map((v) => v.slice(0, 100)).filter((v) => v.trim() !== '').slice(0, 100);
        const filters: QueueFilters = {
          portfolio: qs('portfolio'), region: qs('region'), grantProgram: qs('grantProgram'), programOffice: qs('programOffice'),
          recipient: qs('recipient'), gsModule: qs('gsModule'), gms: qs('gms'), gmo: qs('gmo'), alert: qs('alert'),
          decision: qs('decision'), decisionBy: qs('decisionBy'), decisionOn: qs('decisionOn'),
        };
        const nowMs = Date.now();
        // PERM-01: payment-request rows are data of FEATURE_MPA members; an ALL_USERS member without it sees an empty grid.
        // AB#ST-029, criterion 2: the Payment Requests Queue shows every request, not only the user's assignments.
        const allRows = currentGroups(req).has('FEATURE_MPA') ? store.listAllPaymentRequestQueue() : [];
        const rows = allRows.filter((r) => id === null || String(r.id) === id);
        const tab = parseQueueTab(url.searchParams.get('tab')) ?? defaultQueueTab(rows, filters, nowMs);
        // AB#ST-014, FR-GRID-04: "order=<column>:<asc|desc>" from the header links; an unknown column leaves the default order.
        const [orderCol, orderDir] = (url.searchParams.get('order') ?? '').split(':');
        const sort = (QUEUE_SORT_KEYS as readonly string[]).includes(orderCol) ? (orderCol as QueueSortKey) : undefined;
        // AB#ST-013, FR-GRID-03: the page and rows per page (default 10 on this grid).
        const page = renderToStaticMarkup(
          createElement(PaymentRequestsQueue, {
            rows,
            tab,
            filters,
            nowMs,
            page: parsePage(url.searchParams.get('page')),
            pageSize: parsePageSize(url.searchParams.get('size'), defaultPageSize('paymentRequests')),
            sort,
            dir: orderDir === 'desc' ? 'desc' : 'asc',
            // AB#ST-010: a sort header keeps the single-request filter of this page.
            requestId: id ?? undefined,
          })
        );
        return send(200, homeShell('Payment Requests Queue', page, `<script>${QUEUE_SCRIPT}</script>`));
      }

      // AB#ST-008 (FR-MGT-08, PF-07) / AB#ST-031 (BR-MPA-80): Payment Review Inboxes. The group check is in ACTION_POLICY
      // (FEATURE_MPA); each POST is same-site checked and validated again in paymentReviewInbox.ts (program eligibility,
      // email and domain). The list is the All Payment Review Inboxes grid; ?add=1 opens Add Grant Program Routing and
      // ?edit=<grant program> opens Update Grant Program Routing.
      type InboxFormState = { mode: 'add' | 'edit'; program: string; emails: string[]; errors: Record<string, string> };
      const inboxesPage = (notice: string, form?: InboxFormState, canChange = true) => {
        if (form) {
          const title = form.mode === 'add' ? 'Add Grant Program Routing' : 'Update Grant Program Routing';
          return homeShell(
            title,
            renderToStaticMarkup(
              createElement(GrantProgramRoutingForm, {
                mode: form.mode,
                programs: form.mode === 'add' ? listAddableGrantPrograms(store.path) : [],
                program: form.program,
                emails: form.emails,
                errors: form.errors,
                domain: readInboxEmailDomain(),
              })
            ),
            ''
          );
        }
        return homeShell(
          'Payment Review Inboxes',
          renderToStaticMarkup(createElement(PaymentReviewInboxes, { groups: readPaymentReviewInboxGroups(store.path), notice, canChange })),
          ''
        );
      };

      // AB#ST-008, criteria 1-2 and 5-6: the grid; ?add=1 opens the Add Grant Program Routing form; ?edit=<program> the update form.
      if (req.method === 'GET' && url.pathname === '/payment-review-inboxes') {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        if (url.searchParams.get('add') === '1') {
          return send(200, inboxesPage('', { mode: 'add', program: '', emails: [''], errors: {} }));
        }
        const editProgram = (url.searchParams.get('edit') ?? '').slice(0, 200);
        if (editProgram !== '') {
          const group = readPaymentReviewInboxGroups(store.path).find((g) => g.grantProgram === editProgram);
          if (!group) return send(404, 'Not found');
          return send(200, inboxesPage('', { mode: 'edit', program: group.grantProgram, emails: group.emails, errors: {} }));
        }
        const notice = url.searchParams.get('notice');
        const statusNotice = notice === 'saved' ? 'Grant Program Routing saved.' : '';
        // AB#ST-024, criterion 1: the grid is shown to viewers; the Add and Update controls only to FEATURE_MPA_ROUTING.
        return send(200, inboxesPage(statusNotice, undefined, currentGroups(req).has(FEATURE_MPA_ROUTING_GROUP)));
      }

      // The former standalone Add page now opens the Add Grant Program Routing form.
      if (req.method === 'GET' && url.pathname === '/payment-review-inboxes/add') {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        return send(303, '', { Location: '/payment-review-inboxes?add=1' });
      }

      // AB#ST-008, criteria 2-5 (FR-MGT-08, AC5): the Add / Update Grant Program Routing form. Add New Email and Delete change
      // the rows and re-show the form; Save validates every row on the server and saves them (nothing is saved on errors).
      if (req.method === 'POST' && url.pathname === '/payment-review-inboxes/save') {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
        const body = await readBody(req, 20_000);
        const mode: 'add' | 'edit' = body.get('mode') === 'edit' ? 'edit' : 'add';
        const program = (body.get('grantProgram') ?? '').slice(0, 200);
        // The submitted rows are never truncated: a submission over the row limit is refused and the form is shown again
        // with its rows and an error (the body itself is capped by readBody).
        const submittedEmails = body.getAll('email');
        const rows = submittedEmails.length > 0 ? submittedEmails : [''];
        const step = body.get('step') ?? '';
        const showForm = (formRows: string[], errors: Record<string, string> = {}, code = 200) =>
          send(code, inboxesPage('', { mode, program, emails: formRows, errors }));
        // AB#ST-008, criterion 4: more rows than the form can hold is refused before anything is saved.
        if (submittedEmails.length > MAX_INBOX_EMAIL_ROWS) {
          return showForm(rows, { form: `A grant program can have up to ${MAX_INBOX_EMAIL_ROWS} email addresses.` }, 400);
        }
        // AB#ST-008, criterion 4: at the row limit Add New Email is refused with a message; the rows are kept.
        if (step === 'add-email') {
          if (rows.length >= MAX_INBOX_EMAIL_ROWS) {
            return showForm(rows, { form: `A grant program can have up to ${MAX_INBOX_EMAIL_ROWS} email addresses.` });
          }
          return showForm([...rows, '']);
        }
        const removeRow = /^remove:(\d{1,3})$/.exec(step);
        if (removeRow) {
          // A form keeps at least one Email row.
          const index = Number(removeRow[1]);
          const kept = rows.filter((_, i) => i !== index);
          return showForm(kept.length > 0 ? kept : rows);
        }
        if (step !== 'save') return send(400, 'Bad request');
        const result = saveGrantProgramInboxes(store.path, mode, { grantProgram: program, emails: rows }, { name: user.name, email: user.email }, readInboxEmailDomain(), new Date());
        if (!result.ok) return showForm(rows, result.errors, 400);
        return send(303, '', { Location: '/payment-review-inboxes?notice=saved' });
      }

      // ST-012 (FR-MPA-04): Payment Request Detail (read-only). The page is not limited to the user's assignments
      // (AB#ST-029, criterion 2), so any existing request is found; unknown requests answer 404. Tabs: ?tab=info (default) |
      // emails | history; ?email=<id> views one email.
      const prDetail = /^\/payment-requests\/(\d+|PA-\d{8}-\d{8})$/.exec(url.pathname);
      if (req.method === 'GET' && prDetail) {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        // The path carries the numeric ID or the Request ID (see PAYMENT_REQUEST_DETAIL_PATH).
        const pathId = prDetail[1];
        const row = store
          .listAllPaymentRequestQueue()
          .find((r) => (/^\d+$/.test(pathId) ? r.id === Number(pathId) : r.requestNumber === pathId));
        if (!row) return send(404, 'Not found');
        const tab = parseDetailTab(url.searchParams.get('tab'));
        const grants = store.listAllPaymentRequestGrants(row.requestNumber);
        const workflow = store.getPaymentRequestWorkflow(row.requestNumber);
        // ST-012 AC4: every email received for the request and every email sent for it, oldest first.
        const received = store.listPaymentRequestReceivedEmails(row.requestNumber);
        const emails = [...received, ...store.listPaymentRequestSentEmails(row.requestNumber)]
          .sort((a, b) => (a.sentAt < b.sentAt ? -1 : a.sentAt > b.sentAt ? 1 : 0));
        const emailKey = (url.searchParams.get('email') ?? '').slice(0, 40);
        const selectedEmail = emails.find((e) => e.key === emailKey);
        // ST-012 AC5: History tab; the Request Information tab shows the PMS email the request was created from.
        const events = tab === 'history' ? store.listPaymentRequestHistory(row.requestNumber) : [];
        // AB#ST-016, criterion 3 (BAN-05): the user and time of the approval, read only for an Approved request.
        // AB#ST-018, criterion 4 (BAN-06): the same user and time, and the reason, for a Rejected request.
        const approved = (workflow?.status ?? '').trim().toLowerCase() === 'approved';
        const rejected = (workflow?.status ?? '').trim().toLowerCase() === 'rejected';
        // AB#ST-019, criterion 3 (BAN-07): the same user and time, and the reason, for a Cancelled request.
        const cancelledStatus = (workflow?.status ?? '').trim().toLowerCase() === 'cancelled';
        const stamp = approved || rejected || cancelledStatus ? readRequestDecisionStamp(store.path, row.requestNumber) : { user: '', at: '' };
        const rejectionReason = rejected ? readRequestRejectionReason(store.path, row.requestNumber) : '';
        // The latest Reason history event: for a cancelled request this is its Reason for Cancellation (or "Decision via email").
        const cancellationReason = cancelledStatus ? readRequestRejectionReason(store.path, row.requestNumber) : '';
        const page = renderToStaticMarkup(
          createElement(PaymentRequestDetail, {
            row,
            grants,
            tab,
            emails,
            selectedEmail,
            events,
            status: workflow?.status ?? '',
            requestedAmount: workflow?.requestedAmount ?? '',
            ownerEmails: workflow?.ownerEmails ?? [],
            requestReason: workflow?.requestReason ?? '',
            otherDetail: workflow?.otherDetail ?? '',
            originalEmail: store.getPaymentRequestOriginalEmail(row.requestNumber),
            // AB#ST-020, criterion 7: the chosen response, read only for a Return of Funds request.
            returnOfFundsResponse:
              (workflow?.status ?? '').trim().toLowerCase() === 'return of funds'
                ? readReturnOfFundsResponse(store.path, row.requestNumber)
                : '',
            decisionUser: stamp.user,
            decisionAt: stamp.at,
            rejectionReason,
            cancellationReason,
            // AB#PAM-10, criterion 4: the attachments kept with the request (shown on the detail page and the Emails tab).
            attachments: readPaymentRequestAttachments(store.path, row.requestNumber),
          })
        );
        // ST-011 AC2: every action ends on this page, so it also tells open queues to refresh.
        return send(200, homeShell(`Payment Request ${row.requestNumber}`, page, `<script>${QUEUE_CHANGE_SCRIPT}</script>`));
      }

      // ST-017 (FR-MPA-08, N-04): Approve, Reject or Cancel a payment request. The actor is the signed-in user; the
      // request must be on one of that user's grants (checked in recordPaymentRequestDecision).
      const prDecision = /^\/payment-requests\/(PA-\d{8}-\d{8})\/decision$/.exec(url.pathname);
      if (req.method === 'POST' && prDecision) {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        // CSRF: a POST must come from this site (Origin/Referer host matches, or Sec-Fetch-Site says same-origin).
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
        // AB#ST-016, criterion 3 (FR-MPA-08): an approval is recorded only through the Approve pop-ups (Next, then Confirm)
        // on /approve. This legacy route refuses Approve so that it cannot skip the Confirm Approval pop-up.
        if ((body.get('action') ?? '') === 'Approve') return send(403, 'Forbidden');
        // AB#ST-019, criterion 3 (BR-MPA-23): a cancellation needs its Reason for Cancellation, so it is recorded only through
        // the Confirm Cancellation pop-up (/cancel), never through this legacy route.
        if ((body.get('action') ?? '') === 'Cancel') return send(403, 'Forbidden');
        try {
          await recordPaymentRequestDecision(
            store.path,
            prDecision[1],
            body.get('action') ?? '',
            { name: user.name, email: user.email },
            process.env,
            mailer
          );
        } catch (err) {
          // Fixed messages only: database and mail details are not shown to the user.
          const message = err instanceof Error ? err.message : '';
          if (message === 'Payment request not found.') return send(404, 'Not found');
          // ST-028 AC4: an action the request state does not allow is refused (the button being hidden is not enough).
          // AB#ST-065, criterion 6: a second decision gets "A Decision Has Already Been Submitted".
          if (isAlreadySubmittedError(err)) return send(409, alreadySubmittedPage(prDecision[1]));
          if (message === 'Action not allowed.') return send(403, 'Forbidden');
          if (message === 'Invalid decision.' || message === 'Invalid payment request.' || message === 'Invalid rejection reason.') {
            return send(400, 'Bad request');
          }
          // AB#ST-016, criterion 1 (BR-MPA-22): an Approve with an empty or invalid Request Reason or Requested Amount.
          if (message === 'A value is required.') return send(400, 'Bad request');
          return send(502, 'The decision could not be completed. Try again later.');
        }
        return send(303, '', { Location: `/payment-requests/${prDecision[1]}` });
      }

      // ST-028 (PERM-17, PERM-18), criteria 1-2: Confirm Return of Funds, Update Request or Update Routing of a payment
      // request. The actor is the signed-in user; the request must be on one of that user's grants, and the request
      // state is checked in recordPaymentRequestUpdate before any write.
      const prUpdate = /^\/payment-requests\/(PA-\d{8}-\d{8})\/actions$/.exec(url.pathname);
      if (req.method === 'POST' && prUpdate) {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        // CSRF: a POST must come from this site (Origin/Referer host matches, or Sec-Fetch-Site says same-origin).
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
        const body = await readBody(req, 20_000);
        try {
          await recordPaymentRequestUpdate(
            store.path,
            prUpdate[1],
            body.get('action') ?? '',
            { name: user.name, email: user.email },
            Object.fromEntries(body.entries()),
            process.env,
            mailer
          );
        } catch (err) {
          // Fixed messages only: database and mail details are not shown to the user.
          const message = err instanceof Error ? err.message : '';
          if (message === 'Payment request not found.') return send(404, 'Not found');
          // ST-028 AC4: an action the request state does not allow is refused (the button being hidden is not enough).
          if (message === 'Action not allowed.') return send(403, 'Forbidden');
          if (message === 'Invalid action.' || message === 'Invalid payment request.' || message === 'Invalid intake message.') {
            return send(400, 'Bad request');
          }
          return send(502, 'The request could not be updated. Try again later.');
        }
        return send(303, '', { Location: `/payment-requests/${prUpdate[1]}` });
      }

      // AB#ST-014 (FR-MPA-06, POP-08, VAL-01 to VAL-03, BR-MPA-30): the Update Request pop-up. GET shows it with the stored
      // values; POST validates them on the server and saves them through recordPaymentRequestUpdate, which checks the
      // request state and logs every changed field in the request history (AC5).
      const prUpdateRequest = /^\/payment-requests\/(PA-\d{8}-\d{8})\/update-request$/.exec(url.pathname);
      if (prUpdateRequest && (req.method === 'GET' || req.method === 'POST')) {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        const requestRef = prUpdateRequest[1];
        const row = store.listPaymentRequestQueue(user.email).find((r) => r.requestNumber === requestRef);
        if (!row) return send(404, 'Not found');
        const workflow = store.getPaymentRequestWorkflow(requestRef);
        // ST-028 AC4: a decided request takes no further action.
        if (isDecidedRequest({ status: workflow?.status ?? '', decision: row.decision })) return send(403, 'Forbidden');
        const showUpdatePage = (props: UpdateRequestDialogProps, code = 200) =>
          send(
            code,
            htmlPage(
              'Update Request',
              renderToStaticMarkup(createElement(UpdateRequestDialog, props)),
              `/payment-requests/${requestRef}`,
              `<script>${UPDATE_REQUEST_SCRIPT}</script>`
            )
          );
        if (req.method === 'GET') {
          // AB#ST-014, criterion 4: the requested amount is shown as currency (the same format as the detail page).
          return showUpdatePage({
            requestRef,
            values: {
              requestReason: workflow?.requestReason ?? '',
              otherDetail: workflow?.otherDetail ?? '',
              requestedAmount: formatAmountValue(workflow?.requestedAmount ?? ''),
            },
          });
        }
        // CSRF: a POST must come from this site.
        if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
        const body = await readBody(req);
        const submitted: UpdateRequestValues = {
          requestReason: (body.get('requestReason') ?? '').trim(),
          otherDetail: (body.get('otherDetail') ?? '').trim(),
          requestedAmount: (body.get('requestedAmount') ?? '').trim(),
        };
        // AB#ST-014, criteria 3-4 (VAL-01 to VAL-03): field messages are shown on the form; nothing is saved.
        const { errors, values } = validateUpdateRequestValues(submitted);
        if (Object.keys(errors).length > 0) return showUpdatePage({ requestRef, values: submitted, errors }, 400);
        try {
          await recordPaymentRequestUpdate(
            store.path,
            requestRef,
            'Update Request',
            { name: user.name, email: user.email },
            {
              requestReason: values.requestReason,
              otherDetail: values.otherDetail,
              requestedAmount: values.requestedAmount,
              // The subaccount and payee account numbers are not part of this pop-up; they are kept as stored.
              subaccountNumber: workflow?.subaccountNumber ?? '',
              payeeAccountNumber: workflow?.payeeAccountNumber ?? '',
            },
            process.env,
            mailer
          );
        } catch (err) {
          // Fixed messages only: database and mail details are not shown to the user.
          const message = err instanceof Error ? err.message : '';
          if (message === 'Payment request not found.') return send(404, 'Not found');
          if (message === 'Action not allowed.') return send(403, 'Forbidden');
          if (
            message === 'Invalid action.' ||
            message === 'Invalid payment request.' ||
            message === 'Invalid intake message.' ||
            message === 'A value is required.'
          ) {
            return send(400, 'Bad request');
          }
          return send(502, 'The request could not be updated. Try again later.');
        }
        return send(303, '', { Location: `/payment-requests/${requestRef}` });
      }

      // AB#ST-015 (FR-MPA-07, PF-05, POP-06, POP-07, VAL-07 to VAL-10, BR-MPA-65): the Update Routing Info pop-up. GET shows
      // the choice. POST steps: add-owner and remove:<row> change the owners list, back returns to the choice, next validates
      // the values and shows the match, confirm matches them again on the server and saves them through
      // recordPaymentRequestUpdate (routing re-run, In Review, history and owner emails).
      const prUpdateRouting = /^\/payment-requests\/(PA-\d{8}-\d{8})\/update-routing$/.exec(url.pathname);
      if (prUpdateRouting && (req.method === 'GET' || req.method === 'POST')) {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        const requestRef = prUpdateRouting[1];
        const row = store.listPaymentRequestQueue(user.email).find((r) => r.requestNumber === requestRef);
        if (!row) return send(404, 'Not found');
        const workflow = store.getPaymentRequestWorkflow(requestRef);
        // ST-028 AC4: a decided request takes no further action.
        if (isDecidedRequest({ status: workflow?.status ?? '', decision: row.decision })) return send(403, 'Forbidden');
        const stored = readUpdateRoutingStored(store.path, requestRef);
        const showRouting = (props: UpdateRoutingDialogProps, code = 200) =>
          send(code, htmlPage('Update Routing Info', renderToStaticMarkup(createElement(UpdateRoutingDialog, props)), `/payment-requests/${requestRef}`));
        if (req.method === 'GET') {
          // Both options start unselected; the owners list starts with the owners stored on the request.
          return showRouting({
            requestRef,
            view: 'choose',
            values: { routingOption: '', documentNumber: '', subaccountNumber: '', payeeAccountNumber: '', owners: stored.owners },
          });
        }
        // CSRF: a POST must come from this site.
        if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
        const body = await readBody(req);
        const option = body.get('routingOption') ?? '';
        const submitted: UpdateRoutingValues = {
          routingOption: option === 'documentNumber' || option === 'subaccount' ? option : '',
          documentNumber: (body.get('documentNumber') ?? '').trim(),
          subaccountNumber: (body.get('subaccountNumber') ?? '').trim(),
          payeeAccountNumber: (body.get('payeeAccountNumber') ?? '').trim(),
          owners: body.getAll('owner').map((o) => o.trim()),
        };
        const showChoice = (values: UpdateRoutingValues, errors: Record<string, string> = {}, code = 200) =>
          showRouting({ requestRef, view: 'choose', values, errors }, code);
        const step = body.get('step') ?? '';
        if (step === 'add-owner') return showChoice({ ...submitted, owners: [...submitted.owners, ''] });
        const removeRow = /^remove:(\d{1,3})$/.exec(step);
        if (removeRow) {
          const index = Number(removeRow[1]);
          return showChoice({ ...submitted, owners: submitted.owners.filter((_, i) => i !== index) });
        }
        if (step === 'back') return showChoice(submitted);
        if (step === 'next' || step === 'confirm') {
          // AB#ST-015, criteria 1-4 (VAL-07 to VAL-10): the values are validated on the server before any match or write.
          const { errors, values } = validateUpdateRoutingValues(submitted);
          if (Object.keys(errors).length > 0) return showChoice(submitted, errors, 400);
          // AB#ST-015, criteria 2 and 5: no match gives blank details and a disabled Confirm.
          const match = matchUpdateRouting(store.path, values);
          if (step === 'next') return showRouting({ requestRef, view: 'confirm', values, match });
          // AB#ST-015, criterion 5: Confirm is refused without a match.
          if (match === null) return send(400, 'Bad request');
          try {
            await recordPaymentRequestUpdate(
              store.path,
              requestRef,
              'Update Routing',
              { name: user.name, email: user.email },
              {
                documentNumber: match.documentNumber,
                recipientName: [...new Set(match.grants.map((g) => g.recipient).filter((r) => r !== ''))].join(', '),
                // The amount is kept as stored; the routing does not change it.
                requestedAmount: stored.requestedAmount,
                // The subaccount and payee account numbers change only for the subaccount option.
                subaccountNumber: values.routingOption === 'subaccount' ? values.subaccountNumber : stored.subaccountNumber,
                payeeAccountNumber: values.routingOption === 'subaccount' ? values.payeeAccountNumber : stored.payeeAccountNumber,
                ownerEmails: values.owners,
              },
              process.env,
              mailer
            );
          } catch (err) {
            // Fixed messages only: database and mail details are not shown to the user.
            const message = err instanceof Error ? err.message : '';
            if (message === 'Payment request not found.') return send(404, 'Not found');
            if (message === 'Action not allowed.') return send(403, 'Forbidden');
            if (message === 'Invalid action.' || message === 'Invalid payment request.' || message === 'Invalid intake message.') {
              return send(400, 'Bad request');
            }
            return send(502, 'The request could not be updated. Try again later.');
          }
          return send(303, '', { Location: `/payment-requests/${requestRef}` });
        }
        return send(400, 'Bad request');
      }

      // AB#ST-020 (FR-MPA-11, POP-04, POP-05, VAL-06, BR-MPA-22 to BR-MPA-26): the Confirm Return of Funds pop-ups.
      // The Update Request form comes first when the Request Reason or Requested Amount is empty; then the Return of
      // Funds pop-up; the reopen option shows the Action Required notice first. The response is recorded by
      // recordPaymentRequestUpdate, which checks the request state and the owners again on the server.
      const prConfirm = /^\/payment-requests\/(PA-\d{8}-\d{8})\/confirm-return-of-funds$/.exec(url.pathname);
      if (prConfirm && (req.method === 'GET' || req.method === 'POST')) {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        const requestRef = prConfirm[1];
        const row = store.listPaymentRequestQueue(user.email).find((r) => r.requestNumber === requestRef);
        if (!row) return send(404, 'Not found');
        const workflow = store.getPaymentRequestWorkflow(requestRef);
        // ST-028 AC4: a decided request takes no further action.
        if (isDecidedRequest({ status: workflow?.status ?? '', decision: row.decision })) return send(403, 'Forbidden');
        const actor = { name: user.name, email: user.email };
        const showPage = (props: ReturnOfFundsDialogProps, code = 200) =>
          send(
            code,
            htmlPage(
              'Confirm Return of Funds',
              renderToStaticMarkup(createElement(ReturnOfFundsDialog, props)),
              `/payment-requests/${requestRef}`,
              props.view === 'confirm' ? `<script>${RETURN_OF_FUNDS_SCRIPT}</script>` : ''
            )
          );
        // AB#ST-020, criterion 1 (VAL-06): the Request Reason and Requested Amount are required before Confirm.
        const missingValues = (v: ReturnOfFundsValues): Record<string, string> => {
          const errors: Record<string, string> = {};
          if (v.requestReason.trim() === '') errors.requestReason = RETURN_OF_FUNDS_REQUIRED_MESSAGE;
          if (v.requestedAmount.trim() === '') errors.requestedAmount = RETURN_OF_FUNDS_REQUIRED_MESSAGE;
          return errors;
        };
        const sendUpdateFailure = (err: unknown) => {
          // Fixed messages only: database and mail details are not shown to the user.
          const message = err instanceof Error ? err.message : '';
          if (message === 'Payment request not found.') return send(404, 'Not found');
          if (message === 'Action not allowed.') return send(403, 'Forbidden');
          if (
            message === 'Invalid action.' ||
            message === 'Invalid payment request.' ||
            message === 'Invalid intake message.' ||
            message === 'A value is required.'
          ) {
            return send(400, 'Bad request');
          }
          return send(502, 'The request could not be updated. Try again later.');
        };

        if (req.method === 'GET') {
          const stored: ReturnOfFundsValues = {
            requestedAmount: workflow?.requestedAmount ?? '',
            requestReason: workflow?.requestReason ?? '',
            otherDetail: workflow?.otherDetail ?? '',
            subaccountNumber: workflow?.subaccountNumber ?? '',
            payeeAccountNumber: workflow?.payeeAccountNumber ?? '',
          };
          const missing = missingValues(stored);
          if (Object.keys(missing).length > 0) return showPage({ requestRef, view: 'update', values: stored, errors: missing });
          // AB#ST-020, criterion 4 (POP-05): choosing the reopen option (GET ?choice=reopen) shows the Action Required
          // notice first. Its OK returns here with ack=1, and the confirm view keeps the reopen option selected.
          // AB#ST-020, criterion 4: the OK of the notice must carry a token the server issued for this request and user.
          const reopenChosen = url.searchParams.get('choice') === 'reopen';
          const ackParam = (url.searchParams.get('ack') ?? '').slice(0, 100);
          const ackValid = reopenChosen && verifyReopenAck(ackParam, requestRef, user.email);
          if (reopenChosen && !ackValid) {
            return showPage({ requestRef, view: 'action-required', ackToken: issueReopenAck(requestRef, user.email) });
          }
          return showPage({
            requestRef,
            view: 'confirm',
            selected: reopenChosen ? RETURN_OF_FUNDS_REOPEN_OPTION : '',
            ackToken: ackValid ? ackParam : '',
          });
        }

        // CSRF: a POST must come from this site.
        if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
        const body = await readBody(req, 20_000);
        const step = body.get('step') ?? '';
        if (step === 'update') {
          const submitted: ReturnOfFundsValues = {
            requestedAmount: body.get('requestedAmount') ?? '',
            requestReason: body.get('requestReason') ?? '',
            otherDetail: body.get('otherDetail') ?? '',
            subaccountNumber: body.get('subaccountNumber') ?? '',
            payeeAccountNumber: body.get('payeeAccountNumber') ?? '',
          };
          const missing = missingValues(submitted);
          if (Object.keys(missing).length > 0) return showPage({ requestRef, view: 'update', values: submitted, errors: missing }, 400);
          try {
            await recordPaymentRequestUpdate(
              store.path,
              requestRef,
              'Update Request',
              actor,
              Object.fromEntries(body.entries()),
              process.env,
              mailer
            );
          } catch (err) {
            return sendUpdateFailure(err);
          }
          return send(303, '', { Location: `/payment-requests/${requestRef}/confirm-return-of-funds` });
        }
        if (step === 'confirm') {
          // AB#ST-020, criterion 3 (BR-MPA-25): exactly one Response to Request is required; duplicate fields are refused.
          const responses = body.getAll('responseToRequest');
          const response = responses.length === 1 ? (responses[0] ?? '') : '';
          const ackValid = verifyReopenAck(body.get('ack') ?? '', requestRef, user.email);
          if (!RETURN_OF_FUNDS_OPTIONS.includes(response)) {
            return showPage({ requestRef, view: 'confirm', errors: { responseToRequest: RETURN_OF_FUNDS_REQUIRED_MESSAGE } }, 400);
          }
          // AB#ST-020, criterion 4 (POP-05): the reopen option is recorded only with a server-issued acknowledgement of the
          // Action Required notice; otherwise the notice is shown again.
          if (response === RETURN_OF_FUNDS_REOPEN_OPTION && !ackValid) {
            return showPage({ requestRef, view: 'action-required', ackToken: issueReopenAck(requestRef, user.email) });
          }
          try {
            // Only the validated option is passed on, never the raw form.
            await recordPaymentRequestUpdate(
              store.path,
              requestRef,
              'Confirm Return of Funds',
              actor,
              { responseToRequest: response },
              process.env,
              mailer
            );
          } catch (err) {
            return sendUpdateFailure(err);
          }
          return send(303, '', { Location: `/payment-requests/${requestRef}` });
        }
        return send(400, 'Bad request');
      }

      // AB#ST-016 (FR-MPA-08, POP-01, VAL-01, VAL-02, BR-MPA-22): Approve. GET shows the Update Request form first when the
      // Request Reason or Requested Amount is empty (criterion 1), otherwise the Confirm Approval pop-up (criterion 2).
      // POST step=update saves the form (Next); POST step=confirm records the approval (criterion 3) through
      // recordPaymentRequestDecision, which checks the request state, the grant scope and the PMS email on the server.
      const prApprove = /^\/payment-requests\/(PA-\d{8}-\d{8})\/approve$/.exec(url.pathname);
      if (prApprove && (req.method === 'GET' || req.method === 'POST')) {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        const requestRef = prApprove[1];
        const row = store.listPaymentRequestQueue(user.email).find((r) => r.requestNumber === requestRef);
        if (!row) return send(404, 'Not found');
        const workflow = store.getPaymentRequestWorkflow(requestRef);
        // ST-028 AC4: a decided request takes no further action.
        // AB#ST-065, criterion 6: a POST on a decided request is a second decision, shown as "already submitted".
        if (isDecidedRequest({ status: workflow?.status ?? '', decision: row.decision })) {
          return req.method === 'POST' ? send(409, alreadySubmittedPage(requestRef)) : send(403, 'Forbidden');
        }
        const actor = { name: user.name, email: user.email };
        const stored: UpdateRequestValues = {
          requestReason: workflow?.requestReason ?? '',
          otherDetail: workflow?.otherDetail ?? '',
          requestedAmount: workflow?.requestedAmount ?? '',
        };
        // AB#ST-016, criterion 1 (VAL-01, VAL-02, BR-MPA-22): the stored Request Reason and Requested Amount must pass the
        // shared Update Request validation before Approve. An empty value gives "A value is required"; a stored amount that
        // is not a number of 0 or more (or a reason outside the list) is reported as well. Used for the form (GET) and the
        // authoritative confirm (POST step=confirm), so a stored invalid value is never approved.
        const missingValues = (v: UpdateRequestValues): Record<string, string> => {
          const { errors } = validateUpdateRequestValues(v);
          const approveErrors: Record<string, string> = {};
          if (errors.requestReason) approveErrors.requestReason = errors.requestReason;
          if (errors.requestedAmount) approveErrors.requestedAmount = errors.requestedAmount;
          return approveErrors;
        };
        const showUpdate = (values: UpdateRequestValues, errors: Record<string, string>, code = 200) =>
          send(
            code,
            htmlPage(
              'Update Request',
              renderToStaticMarkup(
                createElement(UpdateRequestDialog, {
                  requestRef,
                  values,
                  errors,
                  action: `/payment-requests/${requestRef}/approve`,
                  step: 'update',
                  submitLabel: 'Next',
                })
              ),
              `/payment-requests/${requestRef}`,
              `<script>${UPDATE_REQUEST_SCRIPT}</script>`
            )
          );
        const sendApproveFailure = (err: unknown) => {
          // AB#ST-065, criterion 6: a second decision gets "A Decision Has Already Been Submitted".
          if (isAlreadySubmittedError(err)) return send(409, alreadySubmittedPage(requestRef));
          // Fixed messages only: database and mail details are not shown to the user.
          const message = err instanceof Error ? err.message : '';
          if (message === 'Payment request not found.') return send(404, 'Not found');
          if (message === 'Action not allowed.') return send(403, 'Forbidden');
          if (
            message === 'Invalid decision.' ||
            message === 'Invalid action.' ||
            message === 'Invalid payment request.' ||
            message === 'Invalid intake message.' ||
            message === 'A value is required.'
          ) {
            return send(400, 'Bad request');
          }
          return send(502, 'The approval could not be completed. Try again later.');
        };

        if (req.method === 'GET') {
          const missing = missingValues(stored);
          if (Object.keys(missing).length > 0) {
            // AB#ST-016, criterion 1: the Update Request form opens first, with "A value is required" on each empty field.
            return showUpdate({ ...stored, requestedAmount: formatAmountValue(stored.requestedAmount) }, missing);
          }
          // AB#ST-016, criterion 2 (FR-MPA-08): with valid values Approve first opens the Update Request form with a Next
          // button. Next (POST step=update) then redirects to step=confirm, which shows the Confirm Approval pop-up.
          if (url.searchParams.get('step') !== 'confirm') {
            return showUpdate({ ...stored, requestedAmount: formatAmountValue(stored.requestedAmount) }, {});
          }
          // AB#ST-016, criterion 2 (POP-01): the Confirm Approval pop-up names the PMS requester address.
          const requesterEmail = extractAddress(store.getPaymentRequestOriginalEmail(requestRef)?.senderEmail ?? '');
          // AB#ST-016, criterion 3: the Confirm POST must carry the token issued with this pop-up.
          const confirmToken = issueApproveConfirmToken(requestRef, user.email);
          return send(
            200,
            htmlPage(
              'Confirm Approval',
              renderToStaticMarkup(createElement(ApproveConfirmDialog, { requestRef, requesterEmail, confirmToken })),
              `/payment-requests/${requestRef}`
            )
          );
        }

        // CSRF: a POST must come from this site.
        if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
        const body = await readBody(req);
        const step = body.get('step') ?? '';
        if (step === 'update') {
          const submitted: UpdateRequestValues = {
            requestReason: (body.get('requestReason') ?? '').trim(),
            otherDetail: (body.get('otherDetail') ?? '').trim(),
            requestedAmount: (body.get('requestedAmount') ?? '').trim(),
          };
          // AB#ST-014, criteria 3-4 (VAL-01 to VAL-03): field messages are shown on the form; nothing is saved.
          const { errors, values } = validateUpdateRequestValues(submitted);
          if (Object.keys(errors).length > 0) return showUpdate(submitted, errors, 400);
          try {
            await recordPaymentRequestUpdate(
              store.path,
              requestRef,
              'Update Request',
              actor,
              {
                requestReason: values.requestReason,
                otherDetail: values.otherDetail,
                requestedAmount: values.requestedAmount,
                // The subaccount and payee account numbers are not part of this form; they are kept as stored.
                subaccountNumber: workflow?.subaccountNumber ?? '',
                payeeAccountNumber: workflow?.payeeAccountNumber ?? '',
              },
              process.env,
              mailer
            );
          } catch (err) {
            return sendApproveFailure(err);
          }
          // Next: the Confirm Approval pop-up opens (criterion 2).
          return send(303, '', { Location: `/payment-requests/${requestRef}/approve?step=confirm` });
        }
        if (step === 'confirm') {
          // AB#ST-016, criterion 1: the approval needs both values stored; otherwise the Update Request form is shown again.
          const missing = missingValues(stored);
          if (Object.keys(missing).length > 0) {
            return showUpdate({ ...stored, requestedAmount: formatAmountValue(stored.requestedAmount) }, missing, 400);
          }
          // AB#ST-016, criterion 3: a Confirm without a token issued by the Confirm Approval pop-up (a direct POST) is not
          // recorded; the pop-up is opened again, which issues a fresh token.
          if (!verifyApproveConfirmToken(body.get('confirmToken') ?? '', requestRef, user.email)) {
            return send(303, '', { Location: `/payment-requests/${requestRef}/approve?step=confirm` });
          }
          try {
            // AB#ST-016, criterion 3 (AC1, AC2): the status, source, user, time and PMS amounts are stored and the decision
            // email to PMS is queued in recordPaymentRequestDecision, which also checks the request state on the server.
            await recordPaymentRequestDecision(store.path, requestRef, 'Approve', actor, process.env, mailer);
          } catch (err) {
            return sendApproveFailure(err);
          }
          return send(303, '', { Location: `/payment-requests/${requestRef}` });
        }
        return send(400, 'Bad request');
      }

      // AB#ST-018 (FR-MPA-09, POP-02, VAL-04, BR-MPA-22, BR-MPA-23): Reject. The steps are the same as Approve: the Update
      // Request form first (Next), then the Reason for Rejection (Next, 8-255 characters), then the Confirm Rejection pop-up
      // (Confirm). The Confirm POST records the rejection with the reason in recordPaymentRequestDecision.
      const prReject = /^\/payment-requests\/(PA-\d{8}-\d{8})\/reject$/.exec(url.pathname);
      if (prReject && (req.method === 'GET' || req.method === 'POST')) {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        const requestRef = prReject[1];
        const row = store.listPaymentRequestQueue(user.email).find((r) => r.requestNumber === requestRef);
        if (!row) return send(404, 'Not found');
        const workflow = store.getPaymentRequestWorkflow(requestRef);
        // ST-028 AC4: a decided request takes no further action.
        // AB#ST-065, criterion 6: a POST on a decided request is a second decision, shown as "already submitted".
        if (isDecidedRequest({ status: workflow?.status ?? '', decision: row.decision })) {
          return req.method === 'POST' ? send(409, alreadySubmittedPage(requestRef)) : send(403, 'Forbidden');
        }
        const actor = { name: user.name, email: user.email };
        const stored: UpdateRequestValues = {
          requestReason: workflow?.requestReason ?? '',
          otherDetail: workflow?.otherDetail ?? '',
          requestedAmount: workflow?.requestedAmount ?? '',
        };
        // AB#ST-018, criterion 1 (BR-MPA-22, VAL-01, VAL-02): the stored Request Reason and Requested Amount must pass the
        // shared Update Request validation before Reject, as for Approve. Used for the form and for each later step.
        const missingValues = (v: UpdateRequestValues): Record<string, string> => {
          const { errors } = validateUpdateRequestValues(v);
          const rejectErrors: Record<string, string> = {};
          if (errors.requestReason) rejectErrors.requestReason = errors.requestReason;
          if (errors.requestedAmount) rejectErrors.requestedAmount = errors.requestedAmount;
          return rejectErrors;
        };
        const showUpdate = (values: UpdateRequestValues, errors: Record<string, string>, code = 200) =>
          send(
            code,
            htmlPage(
              'Update Request',
              renderToStaticMarkup(
                createElement(UpdateRequestDialog, {
                  requestRef,
                  values,
                  errors,
                  action: `/payment-requests/${requestRef}/reject`,
                  step: 'update',
                  submitLabel: 'Next',
                })
              ),
              `/payment-requests/${requestRef}`,
              `<script>${UPDATE_REQUEST_SCRIPT}</script>`
            )
          );
        const showReason = (reason: string, error: string | undefined, code = 200) =>
          send(
            code,
            htmlPage(
              'Reject Payment Request',
              renderToStaticMarkup(createElement(RejectReasonDialog, { requestRef, reason, error })),
              `/payment-requests/${requestRef}`
            )
          );
        const showConfirm = (reason: string) => {
          const requesterEmail = extractAddress(store.getPaymentRequestOriginalEmail(requestRef)?.senderEmail ?? '');
          // AB#ST-018, criterion 3: the Confirm POST must carry the token issued with this pop-up.
          const confirmToken = issueRejectConfirmToken(requestRef, user.email);
          return send(
            200,
            htmlPage(
              'Confirm Rejection',
              renderToStaticMarkup(createElement(RejectConfirmDialog, { requestRef, requesterEmail, reason, confirmToken })),
              `/payment-requests/${requestRef}`
            )
          );
        };
        const sendRejectFailure = (err: unknown) => {
          // AB#ST-065, criterion 6: a second decision gets "A Decision Has Already Been Submitted".
          if (isAlreadySubmittedError(err)) return send(409, alreadySubmittedPage(requestRef));
          // Fixed messages only: database and mail details are not shown to the user.
          const message = err instanceof Error ? err.message : '';
          if (message === 'Payment request not found.') return send(404, 'Not found');
          if (message === 'Action not allowed.') return send(403, 'Forbidden');
          if (
            message === 'Invalid decision.' ||
            message === 'Invalid action.' ||
            message === 'Invalid payment request.' ||
            message === 'Invalid intake message.' ||
            message === 'Invalid rejection reason.' ||
            message === 'A value is required.'
          ) {
            return send(400, 'Bad request');
          }
          return send(502, 'The rejection could not be completed. Try again later.');
        };

        if (req.method === 'GET') {
          const missing = missingValues(stored);
          const formValues = { ...stored, requestedAmount: formatAmountValue(stored.requestedAmount) };
          // AB#ST-018, criterion 1: the Update Request form opens first, with "A value is required" on each empty field.
          if (Object.keys(missing).length > 0) return showUpdate(formValues, missing);
          if (url.searchParams.get('step') !== 'reason') return showUpdate(formValues, {});
          return showReason('', undefined);
        }

        // CSRF: a POST must come from this site.
        if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
        const body = await readBody(req);
        const step = body.get('step') ?? '';
        if (step === 'update') {
          const submitted: UpdateRequestValues = {
            requestReason: (body.get('requestReason') ?? '').trim(),
            otherDetail: (body.get('otherDetail') ?? '').trim(),
            requestedAmount: (body.get('requestedAmount') ?? '').trim(),
          };
          // AB#ST-014, criteria 3-4 (VAL-01 to VAL-03): field messages are shown on the form; nothing is saved.
          const { errors, values } = validateUpdateRequestValues(submitted);
          if (Object.keys(errors).length > 0) return showUpdate(submitted, errors, 400);
          try {
            await recordPaymentRequestUpdate(
              store.path,
              requestRef,
              'Update Request',
              actor,
              {
                requestReason: values.requestReason,
                otherDetail: values.otherDetail,
                requestedAmount: values.requestedAmount,
                // The subaccount and payee account numbers are not part of this form; they are kept as stored.
                subaccountNumber: workflow?.subaccountNumber ?? '',
                payeeAccountNumber: workflow?.payeeAccountNumber ?? '',
              },
              process.env,
              mailer
            );
          } catch (err) {
            return sendRejectFailure(err);
          }
          // Next: the Reason for Rejection pop-up opens.
          return send(303, '', { Location: `/payment-requests/${requestRef}/reject?step=reason` });
        }
        if (step === 'reason') {
          // AB#ST-018, criterion 2 (VAL-04): the reason is required and 8-255 characters; otherwise it is shown again with the message.
          const reason = (body.get('rejectionReason') ?? '').trim();
          const reasonError = validateRejectReason(reason);
          if (reasonError !== undefined) return showReason(reason, reasonError, 400);
          const missing = missingValues(stored);
          if (Object.keys(missing).length > 0) {
            return showUpdate({ ...stored, requestedAmount: formatAmountValue(stored.requestedAmount) }, missing, 400);
          }
          // AB#ST-018, criterion 3 (POP-02): the Confirm Rejection pop-up names the PMS requester address.
          return showConfirm(reason);
        }
        if (step === 'confirm') {
          // AB#ST-018, criterion 4: the reason is checked again on the server before any write.
          const reason = (body.get('rejectionReason') ?? '').trim();
          if (validateRejectReason(reason) !== undefined) return send(400, 'Bad request');
          const missing = missingValues(stored);
          if (Object.keys(missing).length > 0) {
            return showUpdate({ ...stored, requestedAmount: formatAmountValue(stored.requestedAmount) }, missing, 400);
          }
          // AB#ST-018, criterion 3: a Confirm without a token issued by the Confirm Rejection pop-up (a direct POST) is not
          // recorded; the pop-up is shown again with a fresh token.
          if (!verifyRejectConfirmToken(body.get('confirmToken') ?? '', requestRef, user.email)) return showConfirm(reason);
          try {
            // AB#ST-018, criterion 4 (AC4, BR-MPA-23): the status Rejected, the reason, the user and time are stored, and the
            // decision email to PMS is queued in recordPaymentRequestDecision, which also checks the request state on the server.
            await recordPaymentRequestDecision(
              store.path,
              requestRef,
              'Reject',
              actor,
              process.env,
              mailer,
              new Date(),
              DECISION_SOURCE_IN_APP,
              reason
            );
          } catch (err) {
            return sendRejectFailure(err);
          }
          return send(303, '', { Location: `/payment-requests/${requestRef}` });
        }
        return send(400, 'Bad request');
      }

      // AB#ST-019 (FR-MPA-10, POP-03, VAL-05, BR-MPA-23): Cancel a payment request. GET shows the Confirm Cancellation pop-up.
      // POST checks the Reason for Cancellation (8-255 characters, on the server) and records the cancellation through
      // recordPaymentRequestDecision: status Cancelled, reason, user, time and decision source, and no email to PMS.
      const prCancel = /^\/payment-requests\/(PA-\d{8}-\d{8})\/cancel$/.exec(url.pathname);
      if (prCancel && (req.method === 'GET' || req.method === 'POST')) {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        const requestRef = prCancel[1];
        const row = store.listPaymentRequestQueue(user.email).find((r) => r.requestNumber === requestRef);
        if (!row) return send(404, 'Not found');
        // AB#ST-019, criterion 1 (FR-MPA-10): only an owner of the request may cancel it. Enforced for both the pop-up (GET)
        // and its submission (POST), not only by hiding the Cancel action.
        if (!isPaymentRequestOwner(store.path, requestRef, user.email)) return send(403, 'Forbidden');
        const workflow = store.getPaymentRequestWorkflow(requestRef);
        // ST-028 AC4: a decided request takes no further action.
        // AB#ST-065, criterion 6: a POST on a decided request is a second decision, shown as "already submitted".
        if (isDecidedRequest({ status: workflow?.status ?? '', decision: row.decision })) {
          return req.method === 'POST' ? send(409, alreadySubmittedPage(requestRef)) : send(403, 'Forbidden');
        }
        const showCancel =(reason: string, error: string | undefined, code = 200) =>
          send(
            code,
            htmlPage(
              'Confirm Cancellation',
              renderToStaticMarkup(createElement(CancelDialog, { requestRef, reason, error })),
              `/payment-requests/${requestRef}`
            )
          );
        if (req.method === 'GET') return showCancel('', undefined);

        // CSRF: a POST must come from this site.
        if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
        const body = await readBody(req);
        // AB#ST-019, criterion 2 (VAL-05): the reason is required and 8-255 characters; otherwise the pop-up is shown again.
        const reason = (body.get('cancelReason') ?? '').trim();
        const reasonError = validateRejectReason(reason);
        if (reasonError !== undefined) return showCancel(reason, reasonError, 400);
        try {
          // AB#ST-019, criterion 3: the Cancelled status, reason, user, time and source are stored; no email to PMS is queued.
          await recordPaymentRequestDecision(
            store.path,
            requestRef,
            'Cancel',
            { name: user.name, email: user.email },
            process.env,
            mailer,
            new Date(),
            DECISION_SOURCE_IN_APP,
            reason
          );
        } catch (err) {
          // AB#ST-065, criterion 6: a second decision gets "A Decision Has Already Been Submitted".
          if (isAlreadySubmittedError(err)) return send(409, alreadySubmittedPage(requestRef));
          // Fixed messages only: database and mail details are not shown to the user.
          const message = err instanceof Error ? err.message : '';
          if (message === 'Payment request not found.') return send(404, 'Not found');
          if (message === 'Action not allowed.') return send(403, 'Forbidden');
          if (
            message === 'Invalid decision.' ||
            message === 'Invalid payment request.' ||
            message === 'Invalid rejection reason.' ||
            message === 'A value is required.'
          ) {
            return send(400, 'Bad request');
          }
          return send(502, 'The cancellation could not be completed. Try again later.');
        }
        return send(303, '', { Location: `/payment-requests/${requestRef}` });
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

      // AB#PAM-10, criterion 1: the leftover first/last/email Contacts page is gone; the Contacts menu opens Contacts By Grant.
      if (req.method === 'GET' && url.pathname === '/') {
        return send(303, '', { Location: CONTACTS_BY_GRANT_PATH });
      }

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
        const bucketOf = obligationBucketLookup(store, now);
        const obligation = parseObligationKey(url.searchParams.get('obligation'));
        // AB#PAM-10, round 4 (criterion 2): the Contacts By Grant page is its own grid, so it reads no Grants dashboard counts.
        const contactsOnly = url.pathname === CONTACTS_BY_GRANT_PATH;
        const obligationCounts = contactsOnly ? undefined : countObligationBuckets(store.listGrants({}).map((g) => bucketOf(g.id)));
        const grantRows = store
          .listGrants(filters)
          .filter((g) => matchesGrantKeyword(g, keyword) && (obligation === undefined || bucketOf(g.id) === obligation));
        // AB#ST-013, FR-GRID-03: the grants grid pages 20 rows at a time by default.
        const paging = gridPaging(url.searchParams, url.pathname, grantRows.length, defaultPageSize('other'));
        // AB#PAM-10, round 4 (performance): the role cells of the rows shown read their grants' assignments only.
        const assignmentsOfShown = assignmentsOfGrants(store, grantRows.slice(paging.win.start, paging.win.end).map((g) => g.id));
        const page = renderToStaticMarkup(
          createElement(ContactsByGrant, {
            grants: grantRows,
            paging,
            filters,
            keyword,
            options: grantFilterOptions(store),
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
            filterNotice,
            // AB#ST-030, criterion 1: the email and phone of each staff name in the role cells (the rows shown).
            assignmentsByGrant: assignmentsOfShown,
            // AB#ST-008, criteria 1-2 (FR-GRT-01, FR-GEN-05): the metric tiles count every not-closed grant (not the grid filters).
            // Not drawn on the Contacts By Grant page, so not read there.
            metricTiles: contactsOnly ? undefined : grantMetricTiles(store.listGrants({}).map((g) => g.id), store.listActiveGrantAlerts()),
            // AB#ST-010, AC1: the Alerts column of each grant.
            alertsByGrant: grantAlertsByGrant(store),
            renderers: GRANT_VIEW_RENDERERS,
            // AB#PAM-10, criteria 1-2 / criterion 7: the Contacts view (tabs, Add Recipient Contact) and the panel's keyword search.
            contactsView: url.pathname === CONTACTS_BY_GRANT_PATH,
            assignmentKeyword: (url.searchParams.get('aq') ?? '').slice(0, 100),
          })
        );
        return send(200, htmlPage('Contacts By Grant', page, url.pathname));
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
        const bucketOf = obligationBucketLookup(store, new Date());
        const rows = store
          .listGrants(filters)
          .filter((g) =>
            matchesGrantKeyword(g, keyword) &&
            (members === undefined || members.has(g.id)) &&
            (obligation === undefined || bucketOf(g.id) === obligation));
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

      // AB#ST-016, criterion 3 (FR-HIS-01): "View Email" on a Sent Email history event opens the sent email (read-only, ALL_USERS).
      const sentEmailPath = /^\/sent-emails\/(\d{1,10})$/.exec(url.pathname);
      if (req.method === 'GET' && sentEmailPath) {
        const emailId = Number(sentEmailPath[1]);
        // Only an email linked to a grant history event (its Sent Email event's "View Email") is shown; any other id is 404.
        const access = store.sentEmailAccess(emailId);
        if (!access || !access.onGrantHistory) return send(404, 'Not found');
        // A payment request email follows the Payment Request Detail policy (FEATURE_MPA, PERM-01).
        if (access.paymentRequestRef !== '' && !currentGroups(req).has('FEATURE_MPA')) {
          return send(403, 'Forbidden');
        }
        const email = store.getSentEmail(emailId);
        if (!email) return send(404, 'Not found');
        return send(200, htmlPage('Sent Email', renderToStaticMarkup(createElement(SentEmailView, { email })), '/grants'));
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
        const page = renderToStaticMarkup(
          createElement(ContactsByGrant, {
            selected,
            assignments: store.listAssignments(selected.id),
            // AB#ST-007, criterion 2: Last Updated of the grant record (Grant Detail).
            selectedUpdatedAt: store.getGrantUpdatedAt(selected.id),
            // AB#ST-023, FR-FLT-05: Grant Detail (/grants/:id) is the page the grant is shown on.
            detail: true,
            // AB#ST-013, criterion 1 (FR-GDP-02): the Grant Detail tab (?tab=); Grant Information when none is given.
            tab: parseGrantDetailTab(url.searchParams.get('tab')),
            renderers: GRANT_VIEW_RENDERERS,
            // AB#ST-015, criterion 1 (FR-GDP-04, ROLE ALL_USERS): payment request alert cards at the top of Grant Detail, shown to every
            // user who can open Grant Detail. The Request ID link goes to the Payment Request Detail, which keeps its FEATURE_MPA check.
            paymentRequestAlerts: paymentRequestAlertCardsFor(store, selected.id),
            // AB#ST-016, criteria 1-3 (FR-GDP-05): the right rail (alerts, recipient and UEI details, recent activity).
            rail: grantRailData(store, selected),
            // AB#PAM-10, criterion 1 (FR-GDP-02): the PAM notes of the grant (Grant Information only), newest first; one page is read
            // in SQL (LIMIT and OFFSET), with the total and the pager of the notes.
            notes: onInfoTab ? store.listGrantNotes(selected.id, notesPaging.pageSize, notesPaging.win.start) : undefined,
            notesTotal,
            notesPaging: onInfoTab ? notesPaging : undefined,
            // AB#ST-018, criteria 1-2 (FR-GDP-07): the SF-425 reports of the grant; the "All" toggle (?ffr=all) adds the past ones.
            ffrShowAll: url.searchParams.get('ffr') === 'all',
            ffrReports: store.listFfrReports(selected.id, url.searchParams.get('ffr') === 'all'),
            // AB#ST-017, criteria 1-7 (FR-GDP-06): the Financial Summary lines of the grant; the Active / All toggle (?fin=) defaults to
            // the user's saved choice (Active when none is saved).
            financialLines: store.listFinancialLines(selected.id),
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
              ? grantContactsViewFor(store, selected, url)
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
        const values: string[] =
          kind === 'portfolios'
            ? store.listGrants({}).map((g) => portfolioOf[g.id] ?? '')
            : store.listGrants({}).map((g) => (kind === 'grant-programs' ? g.grantProgram : g.programOffice));
        // AB#ST-003, criterion 2 (FR-GEN-09): ?value= is the record of the clicked value; the value is shown even with no grants.
        const selectedValue = (url.searchParams.get('value') ?? '').slice(0, 200);
        // AB#ST-010, criteria 1-2 (FR-GEN-09): the record page of the clicked value, with a Summary card and a Related Grants grid.
        if (selectedValue !== '') {
          const recordKind: GroupRecordKind = kind === 'grant-programs' ? 'grantProgram' : kind === 'program-offices' ? 'programOffice' : 'portfolio';
          const members = store.groupRecordGrants(recordKind, selectedValue);
          const memberIds = new Set(members.map((m) => m.id));
          // The Summary card reads every related grant; the Related Grants grid reads them after the Grants filters (FR-GRID).
          const related = store.listGrants({}).filter((g) => memberIds.has(g.id));
          // AB#ST-012, FR-GRID-02: the Related Grants filters are multi-select (see grantFiltersFrom).
          const { filters, keyword } = grantFiltersFrom(url.searchParams);
          // AB#ST-011, criterion 2 (FR-GRID-01): the Related Grants keyword search.
          const grants = store.listGrants(filters).filter((g) => memberIds.has(g.id) && matchesGrantKeyword(g, keyword));
          // The selected grant (its assignments panel) must belong to this record.
          const gid = Number(url.searchParams.get('grant'));
          const selected = Number.isInteger(gid) && gid > 0 && memberIds.has(gid) ? store.getGrant(gid) : undefined;
          const kindLabel = kind === 'grant-programs' ? 'Grant Program' : kind === 'program-offices' ? 'Program Office' : 'Portfolio';
          // AB#ST-013, FR-GRID-03: the Related Grants grid pages 20 rows at a time by default.
          const paging = gridPaging(url.searchParams, url.pathname, grants.length, defaultPageSize('other'));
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
              filterOptions: grantFilterOptions(store),
              paging,
              selected,
              assignments: selected ? store.listAssignments(selected.id) : [],
              selectedUpdatedAt: selected ? store.getGrantUpdatedAt(selected.id) : '',
              // AB#ST-015, FR-GRID-05: the Related Grants grid has its own column choice (grid id = its page).
              ...gridColumnProps(store, req, url, gridIdForPath(`/${kind}`)),
              // AB#ST-030, criterion 1: the email and phone of each staff name in the role cells.
              assignmentsByGrant: store.listAssignmentsByGrant(),
              // AB#ST-010, AC1: the Alerts column of each related grant.
              alertsByGrant: grantAlertsByGrant(store),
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

      // AB#ST-025, criteria 1-4, 6 (FR-EXP-01): the Recipients grid exported to .xlsx (every recipient that matches the filters).
      if (req.method === 'GET' && url.pathname === '/recipients/export') {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        // AB#PAM-10, criterion 6: the export holds the rows the grid shows for its tab, search and filters (the same rows as the screen).
        const tab = parseRecipientGridTab(url.searchParams.get('tab'));
        const keyword = (url.searchParams.get('q') ?? '').slice(0, 100);
        const filters = recipientGridFiltersFrom(url.searchParams);
        const today = new Date().toISOString().slice(0, 10);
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
        const filters = recipientGridFiltersFrom(url.searchParams);
        const tab = parseRecipientGridTab(url.searchParams.get('tab'));
        const keyword = (url.searchParams.get('q') ?? '').slice(0, 100);
        const today = new Date().toISOString().slice(0, 10);
        // AB#PAM-10, round 4 (NFR-PRF): the filters, search, tab, sort and paging run in SQL; only the rows of the page are read.
        const total = store.countRecipientGridGroups(filters, tab, keyword);
        // AB#ST-013, FR-GRID-03: the grid pages 20 rows at a time by default; the tab links keep the filters and the search.
        const paging = gridPaging(url.searchParams, url.pathname, total, defaultPageSize('other'));
        const rows = store
          .listRecipientGridPage(filters, tab, keyword, { limit: paging.win.end - paging.win.start, offset: paging.win.start })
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
          })
        );
        return send(200, contactsShell('Recipients', page));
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
          const historyPage = renderToStaticMarkup(
            createElement(RecipientHistoryPage, {
              name,
              uei,
              view: recipientHistoryView(name, url.searchParams, recipientEvents, uei),
            })
          );
          return send(200, contactsShell('Recipient Detail', historyPage));
        }
        // AB#PAM-10, criterion 4 (FR-REC-04): the Contacts tab, read in SQL for this recipient only.
        if (tab === 'contacts') {
          const contactsPage = renderToStaticMarkup(
            createElement(
              RecipientDetailFrame,
              { name, uei, active: 'contacts' },
              createElement(RecipientContactsSection, { contacts: store.listRecipientContacts(name, uei) })
            )
          );
          return send(200, contactsShell('Recipient Detail', contactsPage));
        }
        // AB#PAM-10, criteria 2-3 (FR-REC-03): the Recipient Information tab. The summary card and UEI status come from the recipient's
        // grant record; the related grants are one page read in SQL with the Status and Alert filters (no filter: every status).
        const details = store.grantRecipientDetails(grantSummary.firstGrantId);
        const summary: RecipientSummary = {
          name,
          uei: details.uei,
          recipientState: details.recipientState,
          businessType: details.businessType,
          ein: details.ein,
          ueiRegistrationStatus: details.ueiRegistrationStatus,
          ueiExpirationDate: details.ueiExpirationDate,
        };
        const statusFilter = multiParam(url.searchParams, 'status').filter((s) => GRANT_STATUS_OPTIONS.includes(s));
        const alertFilter = multiParam(url.searchParams, 'alert');
        const filters: GrantFilters = { ...scope, status: statusFilter, alert: alertFilter };
        const size = defaultPageSize('other');
        const requestedOffset = (parsePage(url.searchParams.get('page')) - 1) * size;
        let related = store.listGrantsPage(filters, { limit: size, offset: requestedOffset });
        const paging = gridPaging(url.searchParams, url.pathname, related.total, size);
        if (paging.win.start !== requestedOffset) {
          related = store.listGrantsPage(filters, { limit: size, offset: paging.win.start });
        }
        const alertsByGrant = new Map<number, string[]>(related.rows.map((g) => [g.id, store.listActiveAlertNamesOfGrant(g.id)]));
        // The Alert filter choices: the alerts of every grant of this recipient, read in SQL.
        const alertOptions = distinctSorted(store.listRecipientAlertNames(name, uei));
        const hiddenFields: Record<string, string> = uei === undefined ? { name } : { name, uei };
        const page = renderToStaticMarkup(
          createElement(
            RecipientDetailFrame,
            { name, uei, active: 'info' },
            createElement(RecipientInformation, {
              summary,
              today: new Date().toISOString().slice(0, 10),
              grants: related.rows,
              total: related.total,
              paging,
              alertsByGrant,
              statusFilter,
              alertFilter,
              alertOptions,
              hiddenFields,
              path: url.pathname,
            })
          )
        );
        return send(200, contactsShell('Recipient Detail', page));
      }

      // AB#ST-003, criterion 1 (FR-GEN-03): a FAIN shown without its grant id opens Grant Detail; the grant is found by its FAIN.
      if (req.method === 'GET' && url.pathname === '/grant-detail') {
        const fain = (url.searchParams.get('fain') ?? '').slice(0, 100);
        // AB#P-01, criterion 6 (FR-GEN-03): a closed grant is found too (no status default).
        const grant = fain === '' ? undefined : store.listGrants({ status: [] }).find((g) => g.fain === fain);
        if (!grant) return send(404, 'Not found');
        return send(303, '', { Location: `/grants/${grant.id}` });
      }

      // AB#ST-025, criteria 1-4, 6 (FR-EXP-01): the By Contact grid exported to .xlsx (every contact that matches the filters and scope).
      if (req.method === 'GET' && url.pathname === '/contacts-by-contact/export') {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        const { filters, scope } = contactFiltersFrom(url.searchParams);
        const rows = store.listContacts(filters, scope).rows;
        const maxRows = readExportMaxRows();
        if (rows.length > maxRows) return send(422, exportTooLargePage(maxRows, '/contacts-by-contact'));
        // AB#ST-025, criterion 6 (FR-MGT-05): the export is recorded as a user activity event.
        recordUserActivity(store.path, 'export', `Contacts By Contact: ${rows.length} rows (Excel)`, user.email);
        const table: XlsxCell[][] = [
          ['Name', 'Phone', 'Email', 'Job Title', 'Contact Type', 'Organization', 'Source', 'Status'],
          ...rows.map((c) => [
            textOrDash(c.name),
            textOrDash(c.phone),
            textOrDash(c.email),
            textOrDash(c.jobTitle),
            textOrDash(c.contactType),
            textOrDash(c.organization),
            textOrDash(c.source),
            textOrDash(c.status),
          ]),
        ];
        sendWorkbook(res, 'Contacts By Contact', table);
        return;
      }

      // AB#ST-015, criteria 1-2 (FR-ADM-03): the Email templates screen (administrators, see allowedGroups and ACTION_POLICY).
      // GET lists every template with its on/off state; POST turns one template on or off and returns to the list.
      if (url.pathname === '/admin/email-templates' && (req.method === 'GET' || req.method === 'POST')) {
        if (req.method === 'GET') {
          const notice = url.searchParams.get('saved') === '1' ? 'saved' : undefined;
          return send(200, emailTemplatesPage(store.listAllEmailTemplates(), { notice }));
        }
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        // CSRF: a POST must come from this site.
        if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
        const body = await readBody(req);
        const id = Number(body.get('id'));
        const value = (body.get('active') ?? '').trim();
        // Server-side check of the submitted values: a whole-number id and an On (true) or Off (false) choice.
        if (!Number.isInteger(id) || id <= 0 || (value !== 'true' && value !== 'false')) return send(400, 'Bad request');
        if (!store.setEmailTemplateActive(id, value === 'true')) return send(404, 'Not found');
        return send(303, '', { Location: '/admin/email-templates?saved=1' });
      }

      // AB#ST-016, criteria 1-2 (FR-ADM-04): the Data load monitor shows each nightly job's last run (UPV2_LOG_DATASYNC); POST
      // re-runs one job of the nightly chain and returns to the monitor with the result.
      if (url.pathname === '/admin/data-load' && req.method === 'GET') {
        const rerun = url.searchParams.get('rerun');
        const switched = url.searchParams.get('switched');
        const job = (url.searchParams.get('job') ?? '').slice(0, 100);
        return send(
          200,
          dataLoadMonitorPage(store.path, {
            rerun: rerun === 'ok' || rerun === 'failed' || rerun === 'off' ? rerun : undefined,
            switched: switched === 'on' || switched === 'off' ? switched : undefined,
            job: isNightlyJobCode(job) ? job : undefined,
          })
        );
      }
      if (url.pathname === '/admin/data-load/rerun' && req.method === 'POST') {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        // CSRF: a POST must come from this site.
        if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
        const job = ((await readBody(req)).get('job') ?? '').slice(0, 100);
        // Server-side check: only a job code of the nightly chain can be re-run.
        if (!isNightlyJobCode(job)) return send(400, 'Bad request');
        // AB#ST-054, criterion 1: a switched-off job is not run again; the monitor says so.
        if (!isJobOn(store.path, job)) {
          return send(303, '', { Location: `/admin/data-load?${new URLSearchParams({ rerun: 'off', job }).toString()}` });
        }
        let ok: boolean;
        try {
          ok = await rerunNightlyJob(store.path, job);
        } catch (err) {
          // AB#ST-054, criterion 1: the job was switched off while the re-run waited for the job lock; nothing ran.
          if (err instanceof Error && err.message === JOB_SWITCHED_OFF) {
            return send(303, '', { Location: `/admin/data-load?${new URLSearchParams({ rerun: 'off', job }).toString()}` });
          }
          throw err;
        }
        // AB#ST-027, criterion 2 (PERM-24): the completed re-run is audited with the signed-in administrator.
        auditJobRerun(store.path, job, user.email, ok, new Date());
        const qs = new URLSearchParams({ rerun: ok ? 'ok' : 'failed', job });
        return send(303, '', { Location: `/admin/data-load?${qs.toString()}` });
      }
      // AB#ST-054, criterion 1 (TR-JOB-07): an administrator turns a nightly job on or off. Only a job code of the nightly chain and
      // the state 'on' or 'off' are accepted; the change applies to the next scheduled run and to any re-run.
      if (url.pathname === '/admin/data-load/switch' && req.method === 'POST') {
        const user = currentUser(req);
        if (!user) return send(401, 'Sign in required.');
        // CSRF: a POST must come from this site.
        if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
        const form = await readBody(req);
        const job = (form.get('job') ?? '').slice(0, 100);
        const state = form.get('state') ?? '';
        if (!isNightlyJobCode(job) || (state !== 'on' && state !== 'off')) return send(400, 'Bad request');
        setJobSwitch(store.path, job, state === 'on', user.email, new Date());
        return send(303, '', { Location: `/admin/data-load?${new URLSearchParams({ switched: state, job }).toString()}` });
      }

      // ST-004: read-only By Contact view with statistics.
      if (req.method === 'GET' && url.pathname === '/contacts-by-contact') {
        const { filters, scope } = contactFiltersFrom(url.searchParams);
        const keyword = (url.searchParams.get('q') ?? '').slice(0, 100);
        const all = store.listContacts(filters, scope);
        // AB#PAM-10, criterion 9 (FR-GRID-01): the keyword search narrows the rows; the stats keep every contact.
        const result = keyword.trim() === '' ? all : { ...all, rows: all.rows.filter((c) => contactMatchesKeyword(c, keyword)) };
        // AB#ST-013, FR-GRID-03: the contacts grid pages 20 rows at a time by default.
        const paging = gridPaging(url.searchParams, url.pathname, result.rows.length, defaultPageSize('other'));
        const page = renderToStaticMarkup(
          createElement(ContactsByContact, { result, filters, scope, paging, keyword })
        );
        return send(200, htmlPage('Contacts By Contact', page, '/contacts-by-contact'));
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
        const recipients = withRecipientUei(
          store,
          store.listRecipients(filters).filter((r) => recipientMatchesKeyword(r, keyword))
        );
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
            options: recipientFilterOptions(store),
            expanded: url.searchParams.getAll('expand'),
            selected: open ? recipientSelectionKey(open) : undefined,
            assignmentsByFain: open ? recipientPanelGroups(store, open) : [],
            // AB#ST-030, criterion 1 / AB#PAM-10, round 4 (performance): the email and phone of the staff names of the rows shown only.
            assignmentsByGrant: assignmentsOfGrants(store, shownRecipients.flatMap((r) => r.grants.map((g) => g.id))),
            paging,
            path: CONTACTS_BY_RECIPIENT_PATH,
            keyword,
            // AB#PAM-10, criterion 7: the Assignments panel's keyword search (aq) is applied to the open recipient's assignments.
            assignmentKeyword: (url.searchParams.get('aq') ?? '').slice(0, 100),
          })
        );
        return send(200, contactsShell('Contacts', page));
      }

      // AB#ST-001 (FR-MGT-01, criteria 1-3, PERM-06): Alert Metrics (read-only, OGM_TECH_USERS only; the group check is in allowedGroups,
      // and onRequest answers 403 to every other user, even when the page is requested directly). The daily count of every
      // alert type over the 6-month window, with a grid filtered by Date, Category and Sub-Category and searched by Category or Sub-Category.
      if (req.method === 'GET' && url.pathname === '/alert-metrics') {
        const page = renderToStaticMarkup(createElement(AlertMetricsPage, alertMetricsProps(store, url)));
        return send(200, htmlPage('Alert Metrics', page, '/alert-metrics'));
      }

      // AB#ST-007, criteria 1-3 (FR-MGT-07, PERM-08): Combined Metrics (the group check is in allowedGroups: the metrics feature
      // groups). The Alert Metrics view is shown to every allowed user. The User Metrics view is shown only to administrators
      // (AB#ST-023, criteria 1-2: the User Metrics grids are for ADMINISTRATORS), and its data is read only for that group.
      if (req.method === 'GET' && url.pathname === '/combined-metrics') {
        // AB#ST-007, criterion 1 (FR-MGT-07): the complete User Metrics view (same props as /user-metrics) for the user-metrics group.
        const showUsers = USER_METRICS_GROUPS.some((g) => currentGroups(req).has(g));
        const page = renderToStaticMarkup(
          createElement(CombinedMetricsPage, {
            alerts: createElement(AlertMetricsPage, { ...alertMetricsProps(store, url), embedded: true }),
            users: showUsers
              ? createElement(UserMetricsView, userMetricsProps(url, readUserMetrics(store.path, new Date()), url.pathname))
              : undefined,
          })
        );
        return send(200, htmlPage('Combined Metrics', page, '/combined-metrics'));
      }

      // AB#ST-002, criteria 1-2 (FR-MGT-02): User Metrics (read-only; the group check is in allowedGroups, administrators only).
      // The stacked bar per license group, the 6-month trend and the User Accounts, User Account metrics, User Activity and
      // User Logins tabs (?tab=).
      if (req.method === 'GET' && url.pathname === '/user-metrics') {
        const data = readUserMetrics(store.path, new Date());
        const page = renderToStaticMarkup(
          createElement(UserMetricsPage, userMetricsProps(url, data, url.pathname))
        );
        return send(200, htmlPage('User Metrics', page, '/user-metrics'));
      }

      // AB#ST-028, criterion 1 (PERM-25): Reports (read-only). Every SF-425 report of every grant is listed, with no
      // row-level restriction by portfolio or assignment. The group check is in ALL_USERS_PAGES (ALL_USERS).
      // AB#P-01, criterion 3 (FR-GRID-03): the Reports page pages its rows in SQL (LIMIT and OFFSET) and shows the total count.
      if (req.method === 'GET' && url.pathname === '/reports') {
        const total = store.countAllFfrReports();
        const paging = gridPaging(url.searchParams, url.pathname, total, defaultPageSize('other'));
        const reports = store.listAllFfrReports({ limit: paging.pageSize, offset: paging.win.start });
        const page = renderToStaticMarkup(
          createElement(ReportsPage, {
            reports,
            reportLinks: REPORT_LINKS,
            pager: total > 0
              ? createElement(Pager, {
                  idPrefix: 'reports', label: 'SF-425 report pages', total, win: paging.win, pageSize: paging.pageSize,
                  formAction: paging.formAction, hrefFor: paging.hrefFor, keep: paging.keep,
                })
              : undefined,
          })
        );
        return send(200, htmlPage('Reports', page, '/reports'));
      }

      // AB#ST-001, FR-RPT-01 (criteria 1-5): the Assignment Alerts report, read-only, ALL_USERS (see ALL_USERS_PAGES).
      // Active tab = grants not CLOSED (the grid's default statuses); All tab = every grant. Rows are the grants with an
      // assignment alert; the tiles count the grants of the tab. Edit Assignment is a link to the FR-ASG-01 page.
      if (req.method === 'GET' && (url.pathname === '/reports/assignment-alerts' || url.pathname === '/reports/assignment-alerts/export')) {
        const tab: AssignmentAlertTab = parseAssignmentAlertTab(url.searchParams.get('tab'));
        const alertsByGrant = grantAlertsByGrant(store);
        // An explicit empty status (status: []) keeps every status, closed grants included (the All tab).
        const scope: AssignmentAlertGrant[] = store
          .listGrants(tab === 'all' ? { status: [] } : {})
          .map((g) => ({ ...g, alerts: alertsByGrant.get(g.id) ?? [] }));
        const filters = assignmentAlertFiltersFrom(url.searchParams);
        const rows = assignmentAlertRows(scope, filters);
        // AB#P-10, criterion 1 (FR-EXP-01): the Excel export holds every row of the tab, search and filters (not one page).
        if (url.pathname === '/reports/assignment-alerts/export') {
          const exporter = currentUser(req);
          if (exporter) recordUserActivity(store.path, 'export', `Assignment Alerts: ${rows.length} rows (Excel)`, exporter.email);
          const table: XlsxCell[][] = [
            ['FAIN', 'Alerts', 'Recipient', 'Grant Program', 'GMM/MGM', 'GMS', 'GMO', 'PO', 'PAO'],
            ...rows.map((g): XlsxCell[] => [
              textOrDash(g.fain),
              textOrDash(g.alerts.join(', ')),
              textOrDash(g.recipient),
              textOrDash(g.grantProgram),
              textOrDash(g.gsModule),
              textOrDash(g.people.GMS.join(', ')),
              textOrDash(g.people.GMO.join(', ')),
              textOrDash(g.people.PO.join(', ')),
              textOrDash(g.people.PAO.join(', ')),
            ]),
          ];
          sendReportExport(res, 'Assignment Alerts', table, reportPageHref(url));
          return;
        }
        // AB#ST-013, FR-GRID-03: the report pages 20 rows at a time by default; the tab links keep the filters.
        const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
        const tabBase = new URLSearchParams(url.searchParams);
        tabBase.delete('tab');
        tabBase.delete('page');
        tabBase.delete('size');
        const tabHref = (t: AssignmentAlertTab) => {
          const p = new URLSearchParams(tabBase);
          p.set('tab', t);
          return `${url.pathname}?${p.toString()}`;
        };
        const page = renderToStaticMarkup(
          createElement(AssignmentAlertsReport, {
            rows,
            tiles: assignmentAlertTiles(scope),
            tab,
            tabHref,
            filters,
            options: assignmentAlertOptions(scope),
            paging,
            path: url.pathname,
            // AB#P-10, criterion 1 (FR-EXP-01): the Excel export of the same rows (tab, search and filters).
            exportHref: reportExportHref(url),
            // AB#FIX-07, criterion 1: the Edit Assignment action is shown only while pam.feature.assignmentEdit is on.
            editAssignmentEnabled: isAssignmentEditEnabled(),
          })
        );
        return send(200, htmlPage('Assignment Alerts', page, '/reports/assignment-alerts'));
      }

      // AB#ST-003, criteria 1-2 (FR-RPT-02, BR-ALR-20): the Carryover Alerts report, read-only, ALL_USERS (see ALL_USERS_PAGES).
      // Rows are the not-closed grants with the Carryover Available alert; the tile and totals are over those rows.
      // AB#P-10, criteria 1-3, 6-7: the search, the filters and the Excel export (FR-EXP-01) apply to the same rows as the grid. The
      // tile and the Remaining Amount total count every Carryover row (the grid filters do not change them).
      if (req.method === 'GET' && (url.pathname === '/reports/carryover-alerts' || url.pathname === '/reports/carryover-alerts/export')) {
        const today = new Date().toISOString().slice(0, 10);
        // AB#P-10, criterion 1 (performance): only the grants with the Carryover alert are read; the alert filter runs in SQL.
        const allRows = carryoverAlertRows(
          store.listGrants({ alert: [CARRYOVER_ALERT] }),
          grantAlertsByGrant(store),
          (grantId) => store.listFinancialLines(grantId),
          today,
          store.grantPortfolios()
        );
        const filters = carryoverFiltersFrom(url.searchParams);
        const rows = filterCarryoverRows(allRows, filters);
        if (url.pathname === '/reports/carryover-alerts/export') {
          // AB#ST-025, criterion 4 (pam.export.maxRows): an export never holds a partial set of rows. A search that matches more
          // rows than the configured limit is refused with an explanation, so the workbook is never silently cut short.
          const maxRows = readExportMaxRows(process.env);
          if (rows.length > maxRows) {
            return send(
              413,
              `This export has ${rows.length} rows, more than the limit of ${maxRows}. Narrow the search or the filters, then export again.`,
              { 'Content-Type': 'text/plain; charset=utf-8' }
            );
          }
          const period = (start: string, end: string) => (start === '' && end === '' ? '' : `${start} to ${end}`);
          const cells: XlsxCell[][] = [
            [...CARRYOVER_EXPORT_HEADERS],
            ...rows.map((r): XlsxCell[] => [
              r.fain,
              r.recipient,
              period(r.projectPeriodStart, r.projectPeriodEnd),
              r.daysUntilEnd ?? '',
              r.remaining,
              r.status,
              r.people.GMS.join(', '),
              r.people.GMO.join(', '),
              r.people.PO.join(', '),
              r.people.PAO.join(', '),
            ]),
          ];
          res.writeHead(200, {
            'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition': `attachment; filename="${exportFileName('Carryover', today)}"`,
            'Cache-Control': 'no-store',
          });
          res.end(buildXlsx('Carryover', cells));
          return;
        }
        const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
        // The Export and Refresh links keep the search and the filters (not the page).
        const linkQuery = new URLSearchParams(url.searchParams);
        linkQuery.delete('page');
        linkQuery.delete('size');
        const query = linkQuery.toString();
        const page = renderToStaticMarkup(
          createElement(CarryoverAlertsReport, {
            rows,
            tile: carryoverTile(allRows, store.listActiveGrantAlerts(), today),
            totals: carryoverTotals(allRows),
            paging,
            filters,
            // AB#P-10, criterion 3: the portfolio, region, grant program, program office and GMM/MGM boxes list the N-02 values.
            options: carryoverFilterOptions(allRows, {
              portfolio: fixedListValues(FIXED_LIST_PORTFOLIOS),
              region: fixedListValues(FIXED_LIST_REGIONS),
              grantProgram: fixedListValues(FIXED_LIST_GRANT_PROGRAMS),
              programOffice: fixedListValues(FIXED_LIST_PROGRAM_OFFICES),
              gsModule: fixedListValues(FIXED_LIST_GS_MODULES),
            }),
            path: url.pathname,
            exportHref: `/reports/carryover-alerts/export${query === '' ? '' : `?${query}`}`,
            refreshHref: `${url.pathname}${query === '' ? '' : `?${query}`}`,
          })
        );
        return send(200, htmlPage('Carryover Alerts', page, '/reports/carryover-alerts'));
      }

      // AB#ST-004, criteria 1-2 (FR-RPT-03, BR-ALR-21 to 23): the Closeout Alerts report, read-only, ALL_USERS (see ALL_USERS_PAGES).
      // Rows are the not-closed grants with a closeout alert; the three tiles are counted over those rows, with their trends.
      // AB#P-10, criteria 1-3 (FR-EXP-01, FR-GRID-01, FR-FLT-01): the search, the filters and the Excel export apply to the same rows.
      // The tiles count every closeout row (the grid filters do not change them).
      if (req.method === 'GET' && (url.pathname === '/reports/closeout-alerts' || url.pathname === '/reports/closeout-alerts/export')) {
        const today = new Date().toISOString().slice(0, 10);
        const allRows = closeoutAlertRows(store.listGrants({}), grantAlertsByGrant(store), today, store.grantPortfolios());
        const filters = closeoutFiltersFrom(url.searchParams);
        const rows = filterCloseoutRows(allRows, filters);
        if (url.pathname === '/reports/closeout-alerts/export') {
          const exporter = currentUser(req);
          if (exporter) recordUserActivity(store.path, 'export', `Closeout Alerts: ${rows.length} rows (Excel)`, exporter.email);
          const table: XlsxCell[][] = [
            [...CLOSEOUT_EXPORT_HEADERS],
            ...rows.map((r): XlsxCell[] => [
              textOrDash(r.fain),
              textOrDash(r.alerts.join(', ')),
              textOrDash(r.recipient),
              textOrDash(r.budgetPeriodStart.trim() === '' && r.budgetPeriodEnd.trim() === '' ? '' : `${r.budgetPeriodStart} to ${r.budgetPeriodEnd}`),
              textOrDash(r.projectPeriodStart.trim() === '' && r.projectPeriodEnd.trim() === '' ? '' : `${r.projectPeriodStart} to ${r.projectPeriodEnd}`),
              r.daysUntilEnd ?? EMPTY_VALUE,
              textOrDash(r.status.trim().toUpperCase()),
              textOrDash(r.people.GMS.join(', ')),
              textOrDash(r.people.GMO.join(', ')),
              textOrDash(r.people.PO.join(', ')),
              textOrDash(r.people.PAO.join(', ')),
            ]),
          ];
          sendReportExport(res, 'Closeout Alerts', table, reportPageHref(url));
          return;
        }
        const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
        const page = renderToStaticMarkup(
          createElement(CloseoutAlertsReport, {
            rows,
            tiles: closeoutTiles(allRows, store.listActiveGrantAlerts(), today),
            paging,
            filters,
            // AB#P-10, criterion 3: Portfolio, Region, Grant Program, Program Office and GMM/MGM list the N-02 values.
            options: closeoutFilterOptions(allRows, {
              portfolio: fixedListValues(FIXED_LIST_PORTFOLIOS),
              region: fixedListValues(FIXED_LIST_REGIONS),
              grantProgram: fixedListValues(FIXED_LIST_GRANT_PROGRAMS),
              programOffice: fixedListValues(FIXED_LIST_PROGRAM_OFFICES),
              gsModule: fixedListValues(FIXED_LIST_GS_MODULES),
            }),
            path: url.pathname,
            exportHref: reportExportHref(url),
          })
        );
        return send(200, htmlPage('Closeout Alerts', page, '/reports/closeout-alerts'));
      }

      // AB#ST-005, criteria 1-3 (FR-RPT-04): the Drawdown Alerts report, read-only, ALL_USERS (see ALL_USERS_PAGES).
      // Active tab = grants not CLOSED and their active document numbers; All tab = every grant and document number. Rows are one
      // per document number with a drawdown alert; the tiles are counted over the tab (the grid filters do not change them).
      // AB#P-10, criteria 1-3 (FR-EXP-01, FR-GRID-01, FR-FLT-01): the search, the filters and the Excel export apply to the same rows.
      if (req.method === 'GET' && (url.pathname === '/reports/drawdown-alerts' || url.pathname === '/reports/drawdown-alerts/export')) {
        const tab: DrawdownTab = parseDrawdownTab(url.searchParams.get('tab'));
        const linesOf = (grantId: number) => store.listFinancialLines(grantId);
        // An explicit empty status (status: []) keeps every status, closed grants included (the All tab).
        const scope = store.listGrants(tab === 'all' ? { status: [] } : {});
        const allRows = drawdownAlertRows(scope, linesOf, tab, store.grantPortfolios());
        const filters: DrawdownAlertFilters = drawdownFiltersFrom(url.searchParams);
        // The default sort of the grid is Document Number, ascending (screen 17).
        const rows = filterDrawdownRows(allRows, filters).sort((a, b) => a.documentNumber.localeCompare(b.documentNumber));
        if (url.pathname === '/reports/drawdown-alerts/export') {
          const exporter = currentUser(req);
          if (exporter) recordUserActivity(store.path, 'export', `Drawdown Alerts: ${rows.length} rows (Excel)`, exporter.email);
          const table: XlsxCell[][] = [
            [...DRAWDOWN_EXPORT_HEADERS],
            ...rows.map((r): XlsxCell[] => [
              textOrDash(r.documentNumber),
              textOrDash(r.alerts.join(', ')),
              textOrDash(r.fain),
              textOrDash(r.recipient),
              textOrDash(r.obligationStart.trim() === '' && r.obligationEnd.trim() === '' ? '' : `${r.obligationStart} to ${r.obligationEnd}`),
              textOrDash(r.people.GMS.join(', ')),
              textOrDash(r.people.GMO.join(', ')),
              textOrDash(r.people.PO.join(', ')),
              textOrDash(r.people.PAO.join(', ')),
            ]),
          ];
          sendReportExport(res, 'Drawdown Alerts', table, reportPageHref(url));
          return;
        }
        // AB#ST-013, FR-GRID-03: the report pages 20 rows at a time by default; the tab links keep the filters.
        const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
        const tabBase = new URLSearchParams(url.searchParams);
        tabBase.delete('tab');
        tabBase.delete('page');
        tabBase.delete('size');
        const tabHref = (t: DrawdownTab) => {
          const p = new URLSearchParams(tabBase);
          p.set('tab', t);
          return `${url.pathname}?${p.toString()}`;
        };
        const page = renderToStaticMarkup(
          createElement(DrawdownAlertsReport, {
            rows,
            tiles: drawdownTiles(allRows, store.listGrants({}), linesOf),
            tab,
            tabHref,
            filters,
            // AB#P-10, criterion 3: Portfolio, Region, Grant Program, Program Office and GMM/MGM list the N-02 values.
            options: drawdownFilterOptions(allRows, {
              portfolio: fixedListValues(FIXED_LIST_PORTFOLIOS),
              region: fixedListValues(FIXED_LIST_REGIONS),
              grantProgram: fixedListValues(FIXED_LIST_GRANT_PROGRAMS),
              programOffice: fixedListValues(FIXED_LIST_PROGRAM_OFFICES),
              gsModule: fixedListValues(FIXED_LIST_GS_MODULES),
            }),
            paging,
            path: url.pathname,
            exportHref: reportExportHref(url),
          })
        );
        return send(200, htmlPage('Drawdown Alerts', page, '/reports/drawdown-alerts'));
      }

      // AB#ST-006, criteria 1-4 (FR-RPT-05): the Amendments (PAA) Alerts report, read-only, ALL_USERS (see ALL_USERS_PAGES).
      // Rows are the Post-Award Amendments of every grant. Active tab = amendments not COMPLETE, with the Substatus filter starting
      // at Submitted (Post Award) when no Substatus parameter is sent; All tab = every amendment, with a Status filter.
      if (req.method === 'GET' && (url.pathname === '/reports/amendment-alerts' || url.pathname === '/reports/amendment-alerts/export')) {
        const tab: AmendmentTab = parseAmendmentTab(url.searchParams.get('tab'));
        const today = new Date();
        // An explicit empty status (status: []) keeps every grant, closed grants included (an amendment is not closed with its grant).
        const allRows = amendmentAlertRows(
          store.listGrants({ status: [] }),
          (grantId) => store.listPostAwardAmendments(grantId),
          today
        );
        // AB#ST-006, criterion 3: an empty hidden Substatus value sent by the form clears the default (no substatus restriction).
        // AB#ST-006, AC4: a fresh Active open applies no substatus restriction, so the grid matches the Total Active Amendments tile.
        const filters: AmendmentAlertFilters = {
          // AB#P-10, criterion 2 (FR-GRID-01): the keyword search.
          q: (url.searchParams.get('q') ?? '').slice(0, 100),
          paaType: multiParam(url.searchParams, 'paaType'),
          substatus: url.searchParams.has('substatus') ? multiParam(url.searchParams, 'substatus') : [],
          status: tab === 'all' ? multiParam(url.searchParams, 'status') : [],
          alert: multiParam(url.searchParams, 'alert'),
        };
        // AB#ST-006, criterion 3: the Substatus selection shown starts at Submitted (Post Award) on the Active tab (display only).
        const substatusShown = url.searchParams.has('substatus')
          ? filters.substatus
          : tab === 'active' ? [PAA_DEFAULT_SUBSTATUS] : [];
        const rows = filterAmendmentRows(allRows, tab, filters);
        // AB#P-10, criterion 1 (FR-EXP-01): the Excel export holds every row of the tab, search and filters (not one page).
        if (url.pathname === '/reports/amendment-alerts/export') {
          const exporter = currentUser(req);
          if (exporter) recordUserActivity(store.path, 'export', `Amendment (PAA) Alerts: ${rows.length} rows (Excel)`, exporter.email);
          const table: XlsxCell[][] = [
            ['Application Number', 'Alerts', 'FAIN', 'Recipient', 'PAA Type', 'Date Received', 'Days Since Received', 'Substatus', 'GMS', 'GMO', 'PO', 'PAO'],
            ...rows.map((r): XlsxCell[] => [
              textOrDash(r.applicationNumber),
              textOrDash(r.alerts.join(', ')),
              textOrDash(r.fain),
              textOrDash(r.recipient),
              textOrDash(r.paaType),
              textOrDash(r.dateReceived),
              r.daysSinceReceived ?? EMPTY_VALUE,
              textOrDash(r.substatus),
              textOrDash(r.people.GMS.join(', ')),
              textOrDash(r.people.GMO.join(', ')),
              textOrDash(r.people.PO.join(', ')),
              textOrDash(r.people.PAO.join(', ')),
            ]),
          ];
          sendReportExport(res, 'Amendment (PAA) Alerts', table, reportPageHref(url));
          return;
        }
        // AB#ST-013, FR-GRID-03: the report pages 20 rows at a time by default; the tab links keep the filters.
        const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
        const tabBase = new URLSearchParams(url.searchParams);
        tabBase.delete('tab');
        tabBase.delete('page');
        tabBase.delete('size');
        const tabHref = (t: AmendmentTab) => {
          const p = new URLSearchParams(tabBase);
          p.set('tab', t);
          return `${url.pathname}?${p.toString()}`;
        };
        // AB#ST-006, criterion 1: a chart item filters the Active tab to its alert or substatus; selecting it again clears it.
        const chartHref = (key: 'alert' | 'substatus', label: string, selected: boolean) => {
          const p = new URLSearchParams(tabBase);
          p.set('tab', 'active');
          p.delete(key);
          p.append(key, selected ? '' : label);
          return `${url.pathname}?${p.toString()}`;
        };
        const activeFilterValue = (values: string[], label: string) =>
          values.some((v) => v.trim().toLowerCase() === label.toLowerCase());
        const alertChart: ChartItem[] = paaAlertBreakdown(allRows).map((item) => {
          const selected = activeFilterValue(filters.alert, item.label);
          return { label: item.label, value: item.value, href: chartHref('alert', item.label, selected), selected };
        });
        const substatusChart: ChartItem[] = paaSubstatusBreakdown(allRows).map((item) => {
          const selected = activeFilterValue(filters.substatus, item.label);
          return { label: item.label, value: item.value, href: chartHref('substatus', item.label, selected), selected };
        });
        const page = renderToStaticMarkup(
          createElement(AmendmentAlertsReport, {
            rows,
            tiles: amendmentTiles(allRows),
            alertChart,
            substatusChart,
            tab,
            tabHref,
            filters: { ...filters, substatus: substatusShown },
            options: {
              paaType: distinctSorted(allRows.map((r) => r.paaType)),
              substatus: [...PAA_SUBSTATUSES],
              status: distinctSorted(allRows.map((r) => r.status)),
              alert: [...PAA_ALERT_TYPES],
            },
            paging,
            path: url.pathname,
            exportHref: reportExportHref(url),
          })
        );
        return send(200, htmlPage('Amendment (PAA) Alerts', page, '/reports/amendment-alerts'));
      }

      // AB#ST-007, criteria 1-3 (FR-RPT-06): the NCC Alerts report, read-only, ALL_USERS (see ALL_USERS_PAGES).
      // Rows are the Non-Competing Continuations of every grant. Active tab = NCCs not Complete; All tab = every NCC, with a Status filter.
      // AB#P-10, criteria 1-3 (FR-EXP-01, FR-GRID-01, FR-FLT-01): the search, the filters and the Excel export apply to the same rows.
      if (req.method === 'GET' && (url.pathname === '/reports/ncc-alerts' || url.pathname === '/reports/ncc-alerts/export')) {
        const tab: NccAlertTab = parseNccAlertTab(url.searchParams.get('tab'));
        const today = new Date();
        // An explicit empty status (status: []) keeps every grant, closed grants included (an NCC is not closed with its grant).
        const allRows = nccAlertRows(
          store.listGrants({ status: [] }),
          (grantId) => store.listNonCompetingContinuations(grantId),
          today,
          store.grantPortfolios()
        );
        const filters: NccAlertFilters = {
          q: (url.searchParams.get('q') ?? '').slice(0, 100),
          alert: multiParam(url.searchParams, 'alert'),
          substatus: multiParam(url.searchParams, 'substatus'),
          status: tab === 'all' ? multiParam(url.searchParams, 'status') : [],
          portfolio: multiParam(url.searchParams, 'portfolio'),
          region: multiParam(url.searchParams, 'region'),
          grantProgram: multiParam(url.searchParams, 'grantProgram'),
          programOffice: multiParam(url.searchParams, 'programOffice'),
          recipient: multiParam(url.searchParams, 'recipient'),
          gsModule: multiParam(url.searchParams, 'gsModule'),
          gms: multiParam(url.searchParams, 'gms'),
          gmo: multiParam(url.searchParams, 'gmo'),
          po: multiParam(url.searchParams, 'po'),
          pao: multiParam(url.searchParams, 'pao'),
        };
        const rows = filterNccAlertRows(allRows, tab, filters);
        // AB#P-10, criterion 1 (FR-EXP-01): the Excel export holds every row of the tab, search and filters (not one page).
        if (url.pathname === '/reports/ncc-alerts/export') {
          const exporter = currentUser(req);
          if (exporter) recordUserActivity(store.path, 'export', `NCC Alerts: ${rows.length} rows (Excel)`, exporter.email);
          const table: XlsxCell[][] = [
            [...NCC_EXPORT_HEADERS],
            ...rows.map((r): XlsxCell[] => [
              textOrDash(r.applicationNumber),
              textOrDash(r.alerts.join(', ')),
              textOrDash(r.fain),
              textOrDash(r.recipient),
              textOrDash(r.dateReceived),
              r.daysSinceReceived ?? EMPTY_VALUE,
              textOrDash(r.substatus),
              textOrDash(r.people.GMS.join(', ')),
              textOrDash(r.people.GMO.join(', ')),
              textOrDash(r.people.PO.join(', ')),
              textOrDash(r.people.PAO.join(', ')),
            ]),
          ];
          sendReportExport(res, 'NCC Alerts', table, reportPageHref(url));
          return;
        }
        // AB#ST-013, FR-GRID-03: the report pages 20 rows at a time by default; the tab links keep the filters.
        const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
        const tabBase = new URLSearchParams(url.searchParams);
        tabBase.delete('tab');
        tabBase.delete('page');
        tabBase.delete('size');
        const tabHref = (t: NccAlertTab) => {
          const p = new URLSearchParams(tabBase);
          p.set('tab', t);
          return `${url.pathname}?${p.toString()}`;
        };
        // AB#ST-007, criterion 1: a chart item filters the Active tab to its alert or substatus; selecting it again clears it.
        const chartHref = (key: 'alert' | 'substatus', label: string, selected: boolean) => {
          const p = new URLSearchParams(tabBase);
          p.set('tab', 'active');
          p.delete(key);
          p.append(key, selected ? '' : label);
          return `${url.pathname}?${p.toString()}`;
        };
        const activeFilterValue = (values: string[], label: string) =>
          values.some((v) => v.trim().toLowerCase() === label.toLowerCase());
        const alertChart: ChartItem[] = nccAlertBreakdown(allRows).map((item) => {
          const selected = activeFilterValue(filters.alert, item.label);
          return { label: item.label, value: item.value, href: chartHref('alert', item.label, selected), selected };
        });
        const substatusChart: ChartItem[] = nccSubstatusBreakdown(allRows).map((item) => {
          const selected = activeFilterValue(filters.substatus, item.label);
          return { label: item.label, value: item.value, href: chartHref('substatus', item.label, selected), selected };
        });
        const page = renderToStaticMarkup(
          createElement(NccAlertsReport, {
            rows,
            tiles: nccAlertTiles(allRows),
            alertChart,
            substatusChart,
            tab,
            tabHref,
            filters,
            // AB#P-10, criterion 3: Portfolio, Region, Grant Program, Program Office and GMM/MGM list the N-02 values.
            options: {
              ...nccFilterOptions(allRows, {
                portfolio: fixedListValues(FIXED_LIST_PORTFOLIOS),
                region: fixedListValues(FIXED_LIST_REGIONS),
                grantProgram: fixedListValues(FIXED_LIST_GRANT_PROGRAMS),
                programOffice: fixedListValues(FIXED_LIST_PROGRAM_OFFICES),
                gsModule: fixedListValues(FIXED_LIST_GS_MODULES),
              }),
              status: distinctSorted(allRows.map((r) => r.status)),
            },
            paging,
            path: url.pathname,
            exportHref: reportExportHref(url),
          })
        );
        return send(200, htmlPage('NCC Alerts', page, '/reports/ncc-alerts'));
      }

      // AB#FIX-06, criteria 1-3 (FR-RPT-07, BR-ALR-30 to BR-ALR-33): the SF-425 Alerts report, read-only, ALL_USERS (see
      // ALL_USERS_PAGES). Rows are the SF-425 reports of every grant that carry an SF-425 alert. Active tab = reports not submitted
      // on grants not CLOSED; All tab = every such report. The filters apply to both tabs.
      if (req.method === 'GET' && (url.pathname === '/reports/sf425-alerts' || url.pathname === '/reports/sf425-alerts/export')) {
        const tab: Sf425AlertsTab = parseSf425AlertsTab(url.searchParams.get('tab'));
        // An explicit empty status (status: []) keeps every grant, closed grants included (the tiles count the not-closed grants).
        const grants = store.listGrants({ status: [] });
        const allRows = sf425AlertRows(grants, store.grantPortfolios(), (grantId) => store.listFfrReports(grantId, true));
        const filters: Sf425AlertFilters = {
          q: (url.searchParams.get('q') ?? '').slice(0, 100),
          alert: multiParam(url.searchParams, 'alert'),
          portfolio: multiParam(url.searchParams, 'portfolio'),
          region: multiParam(url.searchParams, 'region'),
          grantProgram: multiParam(url.searchParams, 'grantProgram'),
          programOffice: multiParam(url.searchParams, 'programOffice'),
          gsModule: multiParam(url.searchParams, 'gsModule'),
          frequency: multiParam(url.searchParams, 'frequency'),
          status: multiParam(url.searchParams, 'status'),
          gms: multiParam(url.searchParams, 'gms'),
          gmo: multiParam(url.searchParams, 'gmo'),
          po: multiParam(url.searchParams, 'po'),
          pao: multiParam(url.searchParams, 'pao'),
        };
        const rows = filterSf425AlertRows(allRows, tab, filters);
        // AB#P-10, criterion 1 (FR-EXP-01): the Excel export holds every row of the tab, search and filters (not one page).
        if (url.pathname === '/reports/sf425-alerts/export') {
          const exporter = currentUser(req);
          if (exporter) recordUserActivity(store.path, 'export', `SF-425 Alerts: ${rows.length} rows (Excel)`, exporter.email);
          const table: XlsxCell[][] = [
            ['Document Number', 'Alerts', 'FAIN', 'Recipient', 'Reporting Period', 'Reporting Frequency', 'Report Status', 'GMS', 'GMO', 'PO', 'PAO'],
            ...rows.map((r): XlsxCell[] => [
              textOrDash(r.documentNumber),
              textOrDash(r.alerts.join(', ')),
              textOrDash(r.fain),
              textOrDash(r.recipient),
              textOrDash(r.reportingPeriod),
              textOrDash(r.reportingFrequency.toUpperCase()),
              textOrDash(r.reportStatus.toUpperCase()),
              textOrDash(r.people.GMS.join(', ')),
              textOrDash(r.people.GMO.join(', ')),
              textOrDash(r.people.PO.join(', ')),
              textOrDash(r.people.PAO.join(', ')),
            ]),
          ];
          sendReportExport(res, 'SF-425 Alerts', table, reportPageHref(url));
          return;
        }
        // AB#ST-013, FR-GRID-03: the report pages 20 rows at a time by default; the tab links keep the filters.
        const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
        const tabBase = new URLSearchParams(url.searchParams);
        tabBase.delete('tab');
        tabBase.delete('page');
        tabBase.delete('size');
        const tabHref = (t: Sf425AlertsTab) => {
          const p = new URLSearchParams(tabBase);
          p.set('tab', t);
          return `${url.pathname}?${p.toString()}`;
        };
        // AB#FIX-06, criterion 1 (SF-425 Delinquency Alert Trend): the daily counts of the SF-425 alerts over the 6-month window
        // (the alert metrics snapshot), one series per alert; the grid filters do not change the chart.
        const range = alertMetricRange(new Date());
        const trend: Sf425TrendSeries[] = alertMetricSeries(readAlertMetricRows(store.path, range), range.days, SF425_ALERT_NAMES)
          .filter((s) => SF425_ALERT_NAMES.includes(s.label))
          .map((s) => ({ alert: s.label, values: s.values }));
        const page = renderToStaticMarkup(
          createElement(Sf425AlertsReport, {
            rows,
            tiles: sf425AlertTiles(grants, store.listActiveGrantAlerts()),
            statusChart: sf425StatusBreakdown(allRows),
            trendDays: range.days,
            trend,
            tab,
            tabHref,
            filters,
            options: sf425FilterOptions(allRows),
            paging,
            path: url.pathname,
            // AB#P-10, criterion 1 (FR-EXP-01): the Excel export of the same rows (tab, search and filters).
            exportHref: reportExportHref(url),
          })
        );
        return send(200, htmlPage('SF-425 Alerts', page, '/reports/sf425-alerts'));
      }

      // AB#ST-010, FR-RPT-09 (criteria 1-3): the Recipient Alerts report, UEI view (the default view), read-only, ALL_USERS
      // (see ALL_USERS_PAGES). Rows are the recipients of the Recipients grid with a UEI alert; the filters are the grid's filters.
      // AB#P-10, criteria 1-2 (FR-EXP-01, FR-GRID-01): the keyword search and the Excel export apply to the rows of the view shown.
      if (req.method === 'GET' && (url.pathname === '/reports/recipient-alerts' || url.pathname === '/reports/recipient-alerts/export')) {
        const today = new Date().toISOString().slice(0, 10);
        const grants = store.listRecipientGridGrants();
        const filters = recipientGridFiltersFrom(url.searchParams);
        const view = ueiAlertView(grants, filters, today, trendDaysFor('uei'));
        // AB#ST-010, FR-RPT-09: the UEI view is shown unless ?view=new asks for the New Recipient view.
        const reportView = parseRecipientAlertsView(url.searchParams.get('view'));
        // AB#ST-030, AC1: the grid shows the rows of the selected tab (UEI or New Recipient).
        const keyword = (url.searchParams.get('q') ?? '').slice(0, 100);
        const needle = keyword.trim().toLowerCase();
        const keywordMatch = (r: { recipient: string; alert: string; uei: string }) =>
          needle === '' || [r.recipient, r.alert, r.uei].some((v) => (v ?? '').toLowerCase().includes(needle));
        const viewRows = (reportView === 'new' ? view.newRecipientRows : view.rows).filter(keywordMatch);
        if (url.pathname === '/reports/recipient-alerts/export') {
          const exporter = currentUser(req);
          if (exporter) recordUserActivity(store.path, 'export', `Recipient Alerts: ${viewRows.length} rows (Excel)`, exporter.email);
          const table: XlsxCell[][] = [
            ['Recipient', 'Alert', 'Active Grants', 'UEI', 'Expiration Date', 'Days from Expiration'],
            ...viewRows.map((r): XlsxCell[] => [
              textOrDash(r.recipient),
              textOrDash(r.alert),
              r.activeGrants,
              textOrDash(r.uei),
              textOrDash(r.expirationDate),
              r.daysFromExpiration ?? EMPTY_VALUE,
            ]),
          ];
          sendReportExport(res, reportView === 'new' ? 'New Recipient Alerts' : 'Recipient Alerts', table, reportPageHref(url));
          return;
        }
        // AB#ST-013, FR-GRID-03: the report pages 20 rows at a time by default.
        const paging = gridPaging(url.searchParams, url.pathname, viewRows.length, defaultPageSize('other'));
        const page = renderToStaticMarkup(
          createElement(RecipientAlertsReport, {
            view: reportView,
            tiles: view.tiles,
            newTiles: view.newRecipientTiles,
            trendDates: view.trendDates,
            trend: view.trend,
            rows: viewRows,
            filters,
            options: { ...recipientGridOptions(grants), alert: [...UEI_ALERT_TYPES] },
            paging,
            path: url.pathname,
            viewHref: (v: RecipientAlertsView) => (v === 'new' ? `${url.pathname}?view=new` : url.pathname),
            keyword,
            // AB#P-10, criterion 1 (FR-EXP-01): the Excel export link (keeps the view, search and filters).
            exportHref: reportExportHref(url),
          })
        );
        return send(200, htmlPage('Recipient Alerts', page, '/reports/recipient-alerts'));
      }

      // AB#ST-009, criteria 1-4 (FR-RPT-08): the Payment Request Alerts report, read-only, ALL_USERS (see ALL_USERS_PAGES).
      // Rows are the payment requests of the queue; payment request data is shown to FEATURE_MPA members only (PERM-01), so other
      // members see an empty report. Active tab = undecided requests; All tab = every request, with the decision filters.
      if (req.method === 'GET' && (url.pathname === '/reports/payment-request-alerts' || url.pathname === '/reports/payment-request-alerts/export')) {
        const tab: PaymentRequestAlertsTab = parsePaymentRequestAlertsTab(url.searchParams.get('tab'));
        const nowMs = Date.now();
        const queueRows = currentGroups(req).has('FEATURE_MPA') ? store.listAllPaymentRequestQueue() : [];
        const allRows = paymentRequestAlertRows(
          queueRows,
          (requestNumber) => store.getPaymentRequestWorkflow(requestNumber)?.status ?? '',
          nowMs
        );
        const filters: PaymentRequestAlertFilters = {
          portfolio: multiParam(url.searchParams, 'portfolio'),
          region: multiParam(url.searchParams, 'region'),
          grantProgram: multiParam(url.searchParams, 'grantProgram'),
          programOffice: multiParam(url.searchParams, 'programOffice'),
          gsModule: multiParam(url.searchParams, 'gsModule'),
          status: multiParam(url.searchParams, 'status'),
          gms: multiParam(url.searchParams, 'gms'),
          gmo: multiParam(url.searchParams, 'gmo'),
          alert: multiParam(url.searchParams, 'alert'),
          // AB#ST-009, criterion 3: the decision filters apply on the All tab only (see filterPaymentRequestAlertRows).
          decision: tab === 'all' ? multiParam(url.searchParams, 'decision') : [],
          decisionBy: tab === 'all' ? multiParam(url.searchParams, 'decisionBy') : [],
          decisionOnFrom: dateFilterValue(url.searchParams.get('decisionOnFrom')),
          decisionOnTo: dateFilterValue(url.searchParams.get('decisionOnTo')),
          // AB#P-10, criteria 2-3 (FR-GRID-01, FR-RPT-08): the keyword search and the Recipient filter, applied in the grid and the export.
          q: (url.searchParams.get('q') ?? '').slice(0, 100),
          recipient: multiParam(url.searchParams, 'recipient'),
        };
        const tabRows = paymentRequestAlertTabRows(allRows, tab);
        const rows = filterPaymentRequestAlertRows(allRows, tab, filters);
        // AB#P-10, criterion 1 (FR-EXP-01): the Excel export of all rows the grid matches (tab, search and filters), not one page.
        if (url.pathname === '/reports/payment-request-alerts/export') {
          const exporter = currentUser(req);
          if (exporter) recordUserActivity(store.path, 'export', `Payment Request Alerts: ${rows.length} rows (Excel)`, exporter.email);
          const table: XlsxCell[][] = [
            ['Request ID', 'FAIN', 'Recipient', 'Alerts', 'Received', 'Due', 'Owner(s)', 'Status', 'Decision', 'Decision By', 'Decision On', 'Portfolio', 'Region', 'Grant Program', 'Program Office', 'GMM/MGM', 'GMS', 'GMO'],
            ...rows.map((r): XlsxCell[] => [
              textOrDash(r.requestId),
              textOrDash(r.fains.join(', ')),
              textOrDash(r.recipients.join(', ')),
              textOrDash(r.alerts.join(', ')),
              textOrDash(r.receivedDate),
              textOrDash(r.dueDate),
              textOrDash(r.owners),
              textOrDash(r.status),
              textOrDash(r.decision),
              textOrDash(r.decisionBy),
              textOrDash(r.decisionOn),
              textOrDash(r.portfolio),
              textOrDash(r.region),
              textOrDash(r.grantProgram),
              textOrDash(r.programOffice),
              textOrDash(r.gsModule),
              textOrDash(r.gms.join(', ')),
              textOrDash(r.gmo.join(', ')),
            ]),
          ];
          sendReportExport(res, 'Payment Request Alerts', table, reportPageHref(url));
          return;
        }
        // AB#ST-013, FR-GRID-03: the report pages 20 rows at a time by default; the tab links keep the filters.
        const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
        const tabBase = new URLSearchParams(url.searchParams);
        tabBase.delete('tab');
        tabBase.delete('page');
        tabBase.delete('size');
        const tabHref = (t: PaymentRequestAlertsTab) => {
          const p = new URLSearchParams(tabBase);
          p.set('tab', t);
          return `${url.pathname}?${p.toString()}`;
        };
        // AB#ST-009, criterion 1: a chart item filters the grid to its status or decision; selecting it again clears it.
        const chartHref = (key: 'status' | 'decision', label: string, selected: boolean, chartTab: PaymentRequestAlertsTab) => {
          const p = new URLSearchParams(tabBase);
          p.set('tab', chartTab);
          p.delete(key);
          p.append(key, selected ? '' : label);
          return `${url.pathname}?${p.toString()}`;
        };
        const selectedIn = (values: string[], label: string) =>
          values.some((v) => v.trim().toLowerCase() === label.toLowerCase());
        const statusChart: ChartItem[] = paymentRequestStatusBreakdown(tabRows).map((item) => {
          const selected = selectedIn(filters.status, item.label);
          return { label: item.label, value: item.value, href: chartHref('status', item.label, selected, tab), selected };
        });
        const decisionChart: ChartItem[] = paymentRequestDecisionBreakdown(allRows).map((item) => {
          const selected = selectedIn(filters.decision, item.label);
          return { label: item.label, value: item.value, href: chartHref('decision', item.label, selected, 'all'), selected };
        });
        const page = renderToStaticMarkup(
          createElement(PaymentRequestAlertsReport, {
            rows,
            tiles: paymentRequestAlertTiles(allRows),
            statusChart,
            decisionChart,
            tab,
            tabHref,
            filters,
            options: {
              // AB#P-10, criterion 3: the Portfolio, Region, Grant Program, Program Office and GMM/MGM choices come from the N-02 lists.
              portfolio: fixedListValues(FIXED_LIST_PORTFOLIOS),
              region: fixedListValues(FIXED_LIST_REGIONS),
              grantProgram: fixedListValues(FIXED_LIST_GRANT_PROGRAMS),
              programOffice: fixedListValues(FIXED_LIST_PROGRAM_OFFICES),
              recipient: distinctSorted(allRows.flatMap((r) => r.recipients)),
              gsModule: fixedListValues(FIXED_LIST_GS_MODULES),
              status: [...PR_ALERT_STATUSES],
              gms: distinctSorted(allRows.flatMap((r) => r.gms)),
              gmo: distinctSorted(allRows.flatMap((r) => r.gmo)),
              alert: distinctSorted(allRows.flatMap((r) => r.alerts)),
              decision: [...PR_ALERT_DECISIONS],
              decisionBy: distinctSorted(allRows.map((r) => r.decisionBy)),
            },
            paging,
            path: url.pathname,
            // AB#P-10, criterion 1 (FR-EXP-01): the Excel export link (keeps the tab, search and filters).
            exportHref: reportExportHref(url),
          })
        );
        return send(200, htmlPage('Payment Request Alerts', page, '/reports/payment-request-alerts'));
      }

      // AB#ST-028, criterion 1 (FR-UI-14, spec 19-reports-notes.md): the Notes report, read-only, ALL_USERS (see ALL_USERS_PAGES).
      // Assumption: the repository has no note data source yet, so the report has no rows and shows "No items available" in its
      // All Notes card. The card and note-cell layout are in place for when the rows are supplied.
      // AB#P-10, criteria 1-2 (FR-EXP-01, FR-GRID-01): the keyword search and the Excel export of the Notes grid (no rows yet).
      if (req.method === 'GET' && (url.pathname === '/reports/notes' || url.pathname === '/reports/notes/export')) {
        const keyword = (url.searchParams.get('q') ?? '').slice(0, 100);
        const noteRows: NoteRow[] = [];
        if (url.pathname === '/reports/notes/export') {
          const exporter = currentUser(req);
          if (exporter) recordUserActivity(store.path, 'export', `Notes: ${noteRows.length} rows (Excel)`, exporter.email);
          const table: XlsxCell[][] = [
            ['FAIN', 'Recipient', 'Notes', 'Note Created By', 'Note Created On', 'Task Status', 'GMS', 'GMO', 'PO', 'PAO'],
          ];
          sendReportExport(res, 'Notes', table, reportPageHref(url));
          return;
        }
        const page = renderToStaticMarkup(
          createElement(NotesReport, {
            rows: noteRows,
            keyword,
            path: url.pathname,
            exportHref: reportExportHref(url),
          })
        );
        return send(200, htmlPage('Notes', page, '/reports/notes'));
      }

      // ST-005: read-only recipient Contact Detail.
      if (req.method === 'GET' && url.pathname === '/contact-detail') {
        const name = (url.searchParams.get('name') ?? '').slice(0, 200);
        const email = (url.searchParams.get('email') ?? '').slice(0, 254);
        const scope = url.searchParams.get('scope') === 'all' ? 'all' : 'active';
        const grantor = url.searchParams.get('type') === 'grantor';
        const detail = store.getContactDetail(
          name,
          email,
          scope,
          new Date().toISOString().slice(0, 10),
          grantor ? 'Grantor' : 'Recipient'
        );
        if (!detail) return send(404, 'Not found');
        // AB#ST-013, AC4: each Load More list starts with one step of rows; Load More asks for more (up to 500).
        const assignmentLimit = parseLoadMoreShown(url.searchParams.get('assignLimit'), LOAD_MORE_STEP);
        const associationLimit = parseLoadMoreShown(url.searchParams.get('assocLimit'), LOAD_MORE_STEP);
        // AB#ST-014, criterion 2: the page gets only the rows of the requested steps (the rest is counted, not rendered);
        // the full counts keep Load More correct.
        const shownDetail = {
          ...detail,
          assignments: detail.assignments.slice(0, assignmentLimit),
          grantAssociations: detail.grantAssociations.slice(0, associationLimit),
        };
        const page = renderToStaticMarkup(
          createElement(ContactDetail, {
            detail: shownDetail,
            scope,
            grantor,
            assignmentLimit,
            associationLimit,
            assignmentTotal: detail.assignments.length,
            associationTotal: detail.grantAssociations.length,
          })
        );
        return send(200, htmlPage('Contact Detail', page, '/contacts-by-contact'));
      }

      // ST-007 AC1: type-ahead suggestions (JSON); same gate as the wizard.
      if (req.method === 'GET' && url.pathname === '/recipient-contacts/search') {
        if (!isContactEditEnabled()) return send(404, 'Not found');
        const q = (url.searchParams.get('q') ?? '').slice(0, 100);
        return send(200, JSON.stringify(store.searchContacts(q)), { 'Content-Type': 'application/json; charset=utf-8' });
      }

      // ST-007: Add Recipient Contact wizard; refused while pam.feature.contactEdit is off.
      if (url.pathname === '/recipient-contacts/new' && (req.method === 'GET' || req.method === 'POST')) {
        if (!isContactEditEnabled()) return send(404, 'Not found');
        // AB#ST-002, criterion 4: where the wizard was opened from (grant, recipient or Contacts); set from the query on GET
        // and from the posted origin on every later step, so the redisplays keep the originating item underlined.
        let origin: WizardOrigin = '';
        const wrap = (props: AddRecipientContactProps, status = 200) =>
          send(
            status,
            htmlPage(
              'Add Recipient Contact',
              renderToStaticMarkup(createElement(AddRecipientContact, { ...props, origin })),
              '/',
              props.step === 1 ? `<script>${TYPE_AHEAD_SCRIPT}</script>` : ''
            )
          );
        const blank: WizardState = {
          start: '', q: '', existing: false, name: '', organization: '', jobTitle: '', department: '',
          email: '', phone: '', roles: [], portalAccess: false, comment: '', grants: [],
        };
        if (req.method === 'GET') {
          // Same rule as sectionFor in layout.ts: a grant query wins over a recipient query.
          origin = url.searchParams.has('grant') ? 'grants' : url.searchParams.has('recipient') ? 'recipients' : '';
          const gid = Number(url.searchParams.get('grant'));
          const grant = Number.isInteger(gid) && gid > 0 ? store.getGrant(gid) : undefined;
          const org = (url.searchParams.get('recipient') ?? '').slice(0, 200);
          return wrap({
            step: 1,
            state: {
              ...blank,
              start: grant ? String(grant.id) : '',
              organization: grant ? grant.recipient : org,
              grants: grant ? [grant.id] : [],
            },
          });
        }
        const body = await readBody(req);
        // AB#ST-002, criterion 4: the POST has no query string, so the origin comes from the posted field. Only the two
        // known values are accepted; anything else is treated as Contacts (the page's default section).
        const postedOrigin = body.get('origin');
        origin = postedOrigin === 'grants' || postedOrigin === 'recipients' ? postedOrigin : '';
        const navCtx = navContextStorage.getStore();
        if (navCtx) navCtx.section = origin === '' ? 'contacts' : origin;
        // AC5: validated fields are not truncated here, so over-limit values get a validation message
        // (the request body itself is capped by readBody).
        const s = (k: string) => body.get(k) ?? '';
        const state: WizardState = {
          start: s('start').slice(0, 20),
          q: s('q').slice(0, 100),
          existing: body.get('existing') === '1',
          name: s('name'),
          // AB#PAM-10, criterion 8: the first and last name come in their own fields (step 2).
          firstName: s('firstName'),
          lastName: s('lastName'),
          organization: s('organization'),
          jobTitle: s('jobTitle'),
          department: s('department'),
          email: s('email'),
          phone: s('phone'),
          roles: body.getAll('roles').slice(0, 10),
          portalAccess: body.get('portalAccess') === '1',
          comment: s('comment'),
          grants: body.getAll('grants').map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 500),
        };
        const startId = Number(state.start);
        if (state.grants.length === 0 && Number.isInteger(startId) && startId > 0 && body.get('step') === '1') {
          state.grants = [startId];
          const g = store.getGrant(startId);
          if (g && state.organization === '') state.organization = g.recipient;
        }
        const step = body.get('step');
        const choicesFor = () =>
          store.listGrantChoices(state.existing ? undefined : store.resolveRecipient(state.organization));
        const toGrantsStep = (errors?: Record<string, string>) => {
          const choices = choicesFor();
          // AC4: the grant the user started from stays pre-selected when it is a valid choice.
          state.grants = state.grants.filter((id) => choices.some((c) => c.id === id));
          return wrap({ step: 3, state, grantChoices: choices, errors });
        };
        const input = () => ({ ...state });

        if (step === '1') {
          const action = body.get('action');
          if (action === 'new') return wrap({ step: 2, state: { ...state, existing: false } });
          if (action === 'choose') {
            // AC1/AC2: only contacts created in PAM can be associated.
            const found = store
              .searchContacts(state.email !== '' ? state.email : state.name)
              .find((c) => c.name === state.name && c.email === state.email);
            if (!found) return wrap({ step: 1, state: { ...state, name: '', email: '' }, searched: true });
            if (found.source !== 'PAM') {
              return wrap({ step: 1, state, results: store.searchContacts(state.q), searched: true, notice: POP_11_MESSAGE });
            }
            state.existing = true;
            return toGrantsStep();
          }
          return wrap({ step: 1, state, results: store.searchContacts(state.q), searched: true });
        }
        if (step === '2') {
          // AB#PAM-10, criterion 8: the contact name is the first and last name joined; each missing part is an error on its field.
          const firstName = (state.firstName ?? '').trim();
          const lastName = (state.lastName ?? '').trim();
          state.name = [firstName, lastName].filter((p) => p !== '').join(' ');
          const errors: Record<string, string> = { ...validateRecipientContact(input()) };
          if (errors.name !== undefined) {
            errors.lastName = errors.lastName ?? errors.name;
            delete errors.name;
          }
          if (firstName === '') errors.firstName = 'Enter a first name.';
          if (lastName === '') errors.lastName = 'Enter a last name.';
          if (!errors.organization && store.resolveRecipient(state.organization) === undefined) {
            errors.organization = 'Enter a recipient name or UEI that exists.';
          }
          if (Object.keys(errors).length > 0) return wrap({ step: 2, state, errors }, 400);
          return toGrantsStep();
        }
        if (step === '3') {
          if (state.grants.length === 0) return toGrantsStep({ grants: 'Choose at least one grant.' });
          return wrap({ step: 4, state, grantChoices: choicesFor() });
        }
        if (step === '4') {
          // Upstream writeback (pam.feature.upstreamWriteback) is off: no upstream call is made on save.
          if (state.existing) {
            // AB#ST-009, criterion 1: the history row records the signed-in user.
            const r = store.associateExistingContact(state.name, state.email, state.grants, currentUser(req)?.name ?? '');
            if (r === 'notPam') return wrap({ step: 1, state, notice: POP_11_MESSAGE });
            if (r === 'invalid') return wrap({ step: 4, state, grantChoices: choicesFor(), errors: { grants: 'Choose at least one valid grant.' } }, 400);
          } else {
            // AB#ST-009, criterion 1: the history row records the signed-in user.
            const r = store.addRecipientContact(input(), state.grants, currentUser(req)?.name ?? '');
            if (!r.ok) {
              if (r.errors.grants) return wrap({ step: 4, state, grantChoices: choicesFor(), errors: r.errors }, 400);
              return wrap({ step: 2, state, errors: r.errors }, 400);
            }
          }
          // ST-043 (MSG-02), criterion 1: the confirmation screen lists the saved grants.
          return wrap({ step: 5, state, grantChoices: choicesFor(), savedCount: new Set(state.grants).size });
        }
        return send(400, 'Bad request');
      }

      // ST-008: Edit Recipient Contact; refused while pam.feature.contactEdit is off.
      if (url.pathname === '/recipient-contacts/edit' && (req.method === 'GET' || req.method === 'POST')) {
        if (!isContactEditEnabled()) return send(404, 'Not found');
        const page = (props: EditRecipientContactProps, status = 200) =>
          send(
            status,
            htmlPage('Edit Recipient Contact', renderToStaticMarkup(createElement(EditRecipientContact, props)), '/')
          );
        if (req.method === 'GET') {
          const contact = store.getEditableContact(
            (url.searchParams.get('name') ?? '').slice(0, 200),
            (url.searchParams.get('email') ?? '').slice(0, 254)
          );
          if (!contact) return send(404, 'Not found');
          return page({ contact });
        }
        // CSRF: a POST must come from this site (Origin/Referer host matches, or Sec-Fetch-Site says same-origin).
        {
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
        }
        const body = await readBody(req);
        const name = body.get('origName') ?? '';
        const email = body.get('origEmail') ?? '';
        const current = store.getEditableContact(name, email);
        if (!current) return send(404, 'Not found');
        // ST-021 AC2 (PERM-15): a non-PAM contact accepts a Comment change only; any submitted
        // value for another field that differs from the stored one is rejected.
        if (!current.pamCreated) {
          const differs = (k: string, cur: string) => body.has(k) && (body.get(k) ?? '') !== cur;
          const rolesSent = body.getAll('roles');
          // Unchecked checkboxes are omitted from a form post, so omitted roles/portalAccess count as
          // empty/false and are compared with the stored values.
          const rolesChanged =
            [...new Set(rolesSent)].sort().join('|') !== [...current.roles].sort().join('|');
          if (
            differs('name', current.name) ||
            differs('email', current.email) ||
            differs('organization', current.organization) ||
            differs('jobTitle', current.jobTitle) ||
            differs('department', current.department) ||
            differs('phone', current.phone) ||
            rolesChanged ||
            (body.get('portalAccess') === '1') !== current.portalAccess
          ) {
            return send(403, 'Forbidden');
          }
        }
        // Fields a non-PAM contact may not change are ignored by the store.
        // For non-PAM contacts every non-comment field is taken from the stored record, so omitted
        // fields can never turn into a change.
        const input = current.pamCreated
          ? {
              name: body.get('name') ?? current.name,
              phone: body.get('phone') ?? '',
              jobTitle: body.get('jobTitle') ?? '',
              department: body.get('department') ?? '',
              portalAccess: body.get('portalAccess') === '1',
              comment: body.get('comment') ?? '',
              roles: body.getAll('roles').slice(0, 10),
              organization: body.get('organization') ?? undefined,
            }
          : {
              name: current.name,
              phone: current.phone,
              jobTitle: current.jobTitle,
              department: current.department,
              portalAccess: current.portalAccess,
              comment: body.get('comment') ?? '',
              roles: [...current.roles],
              organization: current.organization as string | undefined,
            };
        // AB#ST-009, criterion 1: the history rows record the signed-in user.
        const r = store.updateRecipientContact(name, email, input, currentUser(req)?.name ?? '');
        if (!r.ok) {
          if (r.notFound) return send(404, 'Not found');
          return page({ contact: { ...current, ...input, organization: input.organization ?? current.organization, roles: current.pamCreated ? input.roles : current.roles, name: current.pamCreated ? input.name : current.name }, errors: r.errors }, 400);
        }
        const saved = store.getEditableContact(input.name.trim() || name, email) ?? current;
        return page({ contact: current.pamCreated ? saved : (store.getEditableContact(name, email) ?? current), saved: true });
      }

      // ST-009: Send Email form from Grant Detail (?grant=) or Recipient Detail (?recipient=).
      if (url.pathname === '/send-email' && (req.method === 'GET' || req.method === 'POST')) {
        const sender = currentUser(req);
        if (!sender) return send(401, 'Sign in required.');
        // CSRF: a POST must come from this site (Origin/Referer host matches, or Sec-Fetch-Site says same-origin).
        if (req.method === 'POST') {
          const src = [req.headers.origin, req.headers.referer].find((v) => typeof v === 'string' && v !== '') as string | undefined;
          let sameSite = false;
          if (src) {
            try {
              const h = new URL(src).host;
              const hostHdr = (n: string) => {
                const v = req.headers[n];
                return (Array.isArray(v) ? v[0] : v ?? '').toLowerCase();
              };
              sameSite = h.toLowerCase() === hostHdr('host') || (hostHdr('x-forwarded-host') !== '' && h.toLowerCase() === hostHdr('x-forwarded-host'));
            } catch {
              sameSite = false;
            }
          } else {
            sameSite = req.headers['sec-fetch-site'] === 'same-origin';
          }
          if (!sameSite) return send(403, 'Forbidden');
        }
        const posted = req.method === 'POST' ? await readBody(req, 200_000) : undefined;
        const param = (k: string) => (posted ? posted.get(k) : url.searchParams.get(k));
        const gid = Number(param('grant'));
        const recipientName = (param('recipient') ?? '').slice(0, 200);
        const grants =
          Number.isInteger(gid) && gid > 0
            ? [store.getGrant(gid)].filter((g): g is NonNullable<typeof g> => !!g)
            : recipientName !== ''
              ? store.listGrants().filter((g) => g.recipient === recipientName)
              : [];
        if (grants.length === 0) return send(404, 'Not found');
        const byGrant = grants.length === 1 && Number.isInteger(gid) && gid > 0;
        // AB#ST-002, criterion 4: the page belongs to Grants or Recipients by its posted context (grant or recipient), so a
        // redisplay after validation errors keeps the originating item underlined.
        const navCtx = navContextStorage.getStore();
        if (navCtx) navCtx.section = byGrant ? 'grants' : 'recipients';
        const assignments = grants.flatMap((g) => store.listAssignments(g.id));
        const pick = (roles: string[]) => {
          const seen = new Set<string>();
          const out: EmailContact[] = [];
          for (const a of assignments) {
            const k = a.email.trim().toLowerCase();
            if (!roles.includes(a.role) || k === '' || seen.has(k)) continue;
            seen.add(k);
            out.push({ name: a.name, email: a.email.trim(), role: a.role });
          }
          return out;
        };
        const recipientContacts = pick(['AO', 'PI/PD']);
        const grantorContacts = pick(['GMS', 'GMO', 'PO', 'PAO']);
        const templates = [
          ...new Map(grants.flatMap((g) => store.listEmailTemplates(g.id)).map((t) => [t.id, t])).values(),
        ];
        const chosen = param('template') ?? 'custom';
        const tpl = templates.find((t) => String(t.id) === chosen);
        // ST-019 AC2 (PERM-13): outside Production, test mode always applies (mail goes to administrators only).
        const testMode = process.env.NODE_ENV?.trim().toLowerCase() !== 'production';
        const bccAddress = (process.env.PAM_EMAIL_BCC ?? '').trim();
        const values = {
          GrantNumber: grants.map((g) => g.fain).join(', '),
          Recipient: grants[0].recipient,
          SenderName: sender.name,
          SenderEmail: sender.email,
        };
        // ST-026 / BR-EML-01 (AC1-AC3): ###...### placeholders filled from the alert's document and the grants' data.
        const today = new Date().toISOString().slice(0, 10);
        const alertGrant = tpl ? grants.find((g) => store.getAlertDocumentNumber(g.id, tpl.id) !== '') : undefined;
        // The grant whose alert supplies the document number; otherwise the first grant of the record.
        const ctxGrant = alertGrant ?? grants[0];
        const ueiExpiration = store.getGrantUeiExpiration(ctxGrant.id);
        const daysLeft = /^\d{4}-\d{2}-\d{2}$/.test(ueiExpiration)
          ? Math.round((Date.parse(ueiExpiration) - Date.parse(today)) / 86_400_000)
          : undefined;
        const documentNumber = tpl && alertGrant ? store.getAlertDocumentNumber(alertGrant.id, tpl.id) : '';
        const budgets = alertGrant && documentNumber !== '' ? store.listDocumentBudgets(alertGrant.id, documentNumber) : { starts: [], ends: [] };
        const tplContext = {
          fain: ctxGrant.fain,
          recipientName: ctxGrant.recipient,
          ueiNumber: store.getGrantUei(ctxGrant.id),
          numOfDays: daysLeft === undefined ? '' : String(daysLeft),
          expirationDate: ueiExpiration,
          documentNumber,
          budgetStarts: budgets.starts,
          budgetEnds: budgets.ends,
          ffrItems: store.listOverdueFfrReports(ctxGrant.id, today),
          templateName: tpl?.name,
        };
        const fill = (t: string) => convertEmailTemplateToEmailText(fillPlaceholders(t, values), tplContext);
        // TPL-06: every template body ends with the closing (once) before the signature.
        const withClosing = (t: string) => {
          const b = t.trimEnd();
          return b.endsWith(CUSTOM_CLOSING) ? b : b === '' ? CUSTOM_CLOSING : `${b}\n\n${CUSTOM_CLOSING}`;
        };
        // ST-009 AC2/AC3: server-side validation, test-mode routing, send, log, history and confirmation.
        let formState: { to: string; cc: string; subject: string; body: string } | undefined;
        let formError: string | undefined;
        let bodyHtml: string | undefined;
        const fieldErrors: { to?: string; subject?: string; body?: string } = {};
        if (posted) {
          // Rich-text body: sanitized to a formatting whitelist; plain text derived for validation.
          bodyHtml = sanitizeHtml((posted.get('body') ?? '').slice(0, 100_000));
          formState = {
            to: (posted.get('to') ?? '').slice(0, 2000),
            cc: (posted.get('cc') ?? '').slice(0, 2000),
            subject: (posted.get('subject') ?? '').slice(0, 500),
            body: htmlToText(bodyHtml),
          };
          const toList = parseAddresses(formState.to);
          const ccList = parseAddresses(formState.cc);
          // ST-036 (VAL-13, VAL-14), criteria 2 and 3: field messages shown next to To, Subject and Body.
          if (toList.length === 0 || !toList.every(isValidAddress)) fieldErrors.to = TO_INVALID_MESSAGE;
          if (formState.subject.trim() === '') fieldErrors.subject = REQUIRED_MESSAGE;
          if (formState.body === '') fieldErrors.body = REQUIRED_MESSAGE;
          if (Object.keys(fieldErrors).length > 0) formError = 'Correct the errors below and try again.';
          else if (!ccList.every(isValidAddress)) formError = 'Enter valid CC addresses.';
          // The PAM shared mailbox is always BCC'd, so sending requires it to be configured.
          else if (!testMode && !isValidAddress(bccAddress)) formError = 'The email could not be sent because the shared mailbox is not configured.';
          if (!formError) {
            const admins = parseAddresses(process.env.PAM_EMAIL_ADMINS ?? '').filter(isValidAddress);
            if (testMode && admins.length === 0) {
              formError = 'Test mode is on but no system administrator address is configured.';
            } else {
              // ST-030 AC1: a body that already ends with the signature (template) is not signed twice.
              const signature = `${sender.name}\n${sender.email}`;
              const endsSigned = formState.body.trimEnd().endsWith(signature);
              // ST-035: a Custom Email always gets the closing right before the signature, even when the
              // typed body already carries the signature; that signature is removed and re-added after it.
              // TPL-06: named templates get the same closing; it is not added twice when already present.
              const customBody = endsSigned ? formState.body.trimEnd().slice(0, -signature.length).trimEnd() : formState.body;
              const hasClosing = customBody.trimEnd().endsWith(CUSTOM_CLOSING);
              const alreadySigned = endsSigned && hasClosing;
              const customHtml = endsSigned
                ? customBody.split(/\n{2,}/).map((p) => `<p>${escHtml(p).replace(/\n/g, '<br>')}</p>`).join('')
                : `${bodyHtml}`;
              const mail = {
                from: sender,
                to: testMode ? admins : toList,
                cc: testMode ? [] : ccList,
                // ST-010 AC3/AC4: test mode reaches the administrators only; otherwise the shared mailbox is BCC'd.
                bcc: testMode ? [] : [bccAddress],
                subject: formState.subject.trim(),
                // The bold signature is appended here; it is not part of the validated message content.
                // ST-035: Custom Email gets the standard closing line before the signature.
                text: alreadySigned ? formState.body : `${customBody}\n\n${hasClosing ? '' : `${CUSTOM_CLOSING}\n\n`}${sender.name}\n${sender.email}`,
                html: alreadySigned ? `${bodyHtml}` : `${customHtml}${hasClosing ? '' : `<p>${escHtml(CUSTOM_CLOSING)}</p>`}<p><strong>${escHtml(sender.name)}</strong><br><strong>${escHtml(sender.email)}</strong></p>`,
              };
              // ST-028 / BR-EML-03, criterion 1: the audit entry is stored durably before sending, so a
              // sent email is always logged with its history event (completed or retried afterwards).
              let auditId: number | undefined;
              try {
                auditId = store.beginEmailAudit({
                  grantIds: grants.map((g) => g.id),
                  recipient: grants[0].recipient,
                  senderName: sender.name,
                  senderEmail: sender.email,
                  to: mail.to.join('; '),
                  cc: mail.cc.join('; '),
                  bcc: mail.bcc.join('; '),
                  subject: mail.subject,
                  body: mail.text,
                  templateType: tpl ? tpl.name : 'Custom Email',
                  testMode,
                });
              } catch {
                formError = 'The email could not be sent. Try again later.';
              }
              if (!formError && auditId !== undefined) {
                try {
                  await mailer(mail);
                } catch {
                  formError = 'The email could not be sent. Try again later.';
                  try {
                    store.abandonEmailAudit(auditId);
                  } catch {
                    // an unconfirmed entry is never logged as sent
                  }
                }
              }
              if (!formError && auditId !== undefined) {
                try {
                  store.markEmailSent(auditId);
                  store.completeEmailAudit(auditId);
                } catch {
                  // The email is sent; the entry stays in the outbox and is completed on a later retry.
                  try {
                    store.flushEmailAudits();
                  } catch {
                    // retried again on the next send or restart
                  }
                }
                const done = createElement('main', null,
                  createElement('h1', null, 'Email sent'),
                  createElement('p', { role: 'status' }, `Your email "${mail.subject}" was sent${testMode ? ' (test mode: system administrators only)' : ''}.`),
                  // ST-042 AC1 (MSG-01): confirmation names the addresses the email was sent to.
                  createElement('p', { id: 'email-sent-addresses' }, `Email sent to ${[...mail.to, ...mail.cc].join('; ')}`),
                  createElement('a', { href: byGrant ? '/grants' : '/recipients', id: 'email-sent-confirm', role: 'button' }, 'Confirm'));
                return send(200, htmlPage('Email sent', renderToStaticMarkup(done), '/grants'));
              }
            }
          }
        }
        const page = renderToStaticMarkup(
          createElement(SendEmail, {
            error: formError,
            fieldErrors,
            sender,
            recordQuery: byGrant ? { key: 'grant', value: String(grants[0].id) } : { key: 'recipient', value: recipientName },
            recordLabel: byGrant ? grants[0].fain : grants[0].recipient,
            recipientContacts,
            grantorContacts,
            templates,
            template: tpl ? String(tpl.id) : 'custom',
            to: formState ? formState.to : recipientContacts.map((c) => c.email).join('; '),
            cc: formState ? formState.cc : '',
            subject: formState ? formState.subject : tpl ? fill(tpl.subject) : '',
            // ST-030 AC1: a template's filled Body ends with the sender's signature line.
            body: formState ? formState.body : tpl ? `${withClosing(fill(tpl.body))}\n\n${sender.name}\n${sender.email}` : '',
            signed: !!formState,
            bodyHtml,
            bcc: bccAddress,
            testMode,
          })
        );
        return send(200, htmlPage('Send Email', page, '/grants', `<script>${SEND_EMAIL_SCRIPT}</script>`));
      }

      // ST-011: Edit Grantor Assignment; refused while pam.feature.assignmentEdit is off.
      const editAsg = /^\/grants\/(\d+)\/edit-assignment$/.exec(url.pathname);
      if (editAsg && (req.method === 'GET' || req.method === 'POST')) {
        if (!isAssignmentEditEnabled()) return send(404, 'Not found');
        // Authenticated principal required (same mechanism as the other write routes).
        if (!currentUser(req)) return send(401, 'Sign in required.');
        if (req.method === 'POST') {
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
        }
        const grant = store.getGrant(Number(editAsg[1]));
        if (!grant) return send(404, 'Not found');
        // ST-022 AC3 (PERM-16): only MGM grants may have their grantor assignment edited.
        if (grant.gsModule !== 'MGM') {
          return send(403, 'Grantor assignments can be edited only for MGM grants.');
        }
        const show = (errors?: Record<string, string>, saved = false, status = 200, values?: Record<string, { name: string; phone: string; email: string; startDate: string; endDate: string; action?: string }>) =>
          send(status, htmlPage('Edit Grantor Assignment',
            renderToStaticMarkup(createElement(EditGrantorAssignment, { grant, assignments: store.listGrantorAssignments(grant.id), errors, saved, values })),
            '/grants', `<script>${CONFIRM_ASSIGNMENT_SCRIPT}</script><script>${ASSIGNMENT_SELECTION_SCRIPT}</script>`));
        if (req.method === 'GET') return show();
        const body = await readBody(req, 100_000);
        // ST-038-AC1: every existing role is validated, whether or not the client submitted its id.
        const edits = store.listGrantorAssignments(grant.id)
          .map((a) => a.id)
          .map((id) => ({
            id,
            name: body.get(`name-${id}`) ?? '',
            phone: body.get(`phone-${id}`) ?? '',
            email: body.get(`email-${id}`) ?? '',
            startDate: body.get(`start-${id}`) ?? '',
            endDate: body.get(`end-${id}`) ?? '',
            action: body.get(`action-${id}`) ?? '',
          }));
        const redisplay = Object.fromEntries(edits.map((e) => [String(e.id), e]));
        // ST-038 (VAL-19 to VAL-21), criteria 1-4.
        const choiceErrors = validateAssignmentChoices(edits);
        if (Object.keys(choiceErrors).length > 0) return show(choiceErrors, false, 400, redisplay);
        // AB#FIX-07, criterion 2: the store applies each row's Change (submitted values), Remove (row removed) or Keep (no change).
        // AB#ST-009, criterion 1: the history rows record the signed-in user.
        const errors = store.updateGrantorAssignments(grant.id, edits, currentUser(req)?.name ?? '');
        if (errors) return show(errors, false, 400, redisplay);
        // AB#ST-059, criteria 1-2 (TR-INT-05): with the switch off (PAM_FEATURE_UPSTREAMWRITEBACK unset or false) the assignment is saved
        // to the PAM database only and no upstream call is made. ST-016 AC1: with the switch on, retry a failing upstream call, log it,
        // and do not report success.
        if (isUpstreamWritebackEnabled()) {
          const ok = await writebackWithRetry(
            upstream,
            { grantId: grant.id, fain: grant.fain, assignments: store.listGrantorAssignments(grant.id) },
            (attempt, message) => store.logWritebackError(grant.id, attempt, message)
          );
          if (!ok) {
            return show({ form: 'The assignment could not be sent to the upstream system. The failure has been logged.' }, false, 502);
          }
        }
        return show(undefined, true);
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

      const match = /^\/contacts(?:\/(\d+))?$/.exec(url.pathname);
      if (req.method === 'POST' && match) {
        // ST-001 AC1: writes are refused while pam.feature.contactEdit is off.
        if (!isContactEditEnabled()) return send(404, 'Not found');
        const body = await readBody(req);
        const input = { name: body.get('name') ?? '', email: body.get('email') ?? '' };
        const id = match[1] ? Number(match[1]) : undefined;
        const error = validateContact(input);
        if (error) {
          return send(400, render(store, { mode: id ? 'edit' : 'add', selectedId: id, error }));
        }
        // ST-001 AC2: contact is saved to the PAM database.
        // AB#ST-009, criterion 1: the contact history row records the signed-in user.
        const actorName = currentUser(req)?.name ?? '';
        if (id === undefined) store.add(input, actorName);
        else if (!store.update(id, input, actorName)) return send(404, 'Not found');
        return send(303, '', { Location: '/' });
      }

      return send(404, 'Not found');
    } catch (e) {
      // AB#ST-031, criterion 2: the failure is logged (method and error only, no request data) and counted for the repeated-error alert.
      logEvent('error', 'request.failed', { method: req.method ?? '', error: errorText(e) });
      recordRepeatedError('request');
      return send(500, 'Something went wrong.');
    }
  };
  const handler: http.RequestListener = (req, res) => {
    // AB#ST-013, criteria 2-4: the access of this request is resolved before any check or page reads it.
    requestAccess.set(req, resolveAccess(req, store.path));
    return navContextStorage.run(navContextFor(req), () => onRequest(req, res));
  };
  // AB#ST-004, criterion 1: with certificate files configured (PAM_TLS_CERT_PATH, PAM_TLS_KEY_PATH), PAM serves HTTPS only,
  // with TLS 1.2 or higher. Without them PAM serves plain HTTP, which the start-up check allows only behind platform TLS.
  const tls = readTlsFiles(process.env);
  if (tls) return https.createServer({ cert: tls.cert, key: tls.key, minVersion: TLS_MIN_VERSION }, handler);
  // AB#ST-004, criterion 1: behind platform TLS the plain listener refuses any request the platform did not receive over HTTPS.
  if (platformTerminatesTls(process.env)) {
    return http.createServer((req, res) => {
      if (!isForwardedHttps(req.headers)) {
        res.writeHead(421, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('HTTPS is required.');
        return;
      }
      handler(req, res);
    });
  }
  return http.createServer(handler);
}

if (require.main === module) {
  // AB#PAM-10, criterion 2: the settings of the .env file in the repository root are read first (variables already set win).
  loadRepoEnvFile();
  // AB#ST-014, criterion 2: the settings saved by an administrator take effect again at start-up, before the checks below.
  applySavedSettings(process.env.PAM_DB_PATH ?? 'pam.db');
  // AB#PAM-10, criterion 3: every missing or invalid required setting is listed at once, then PAM stops. The checks are:
  // AC1: a valid HHS SSO login address (every unauthenticated page request is sent to SSO);
  // AC2: the PAM support mailbox (the no access page always shows it);
  // AB#ST-004, criteria 1 and 3: HTTPS (TLS 1.2 or higher) or platform TLS, and FIPS mode when PAM_FIPS_MODE=true;
  // AB#ST-036, criteria 1-2 (NFR-MNT-05.2): outside Production, MPA and email test mode must be on.
  const startupProblems = [
    ssoLoginUrlError(readSsoLoginUrl()),
    supportMailboxError(readSupportMailbox()),
    transportConfigError(process.env),
    fipsModeError(process.env),
    testModeStartupError(process.env),
  ].filter((problem): problem is string => typeof problem === 'string' && problem !== '');
  if (startupProblems.length > 0) {
    console.error('PAM cannot start. Correct these settings in the .env file or the environment, then start PAM again:');
    for (const problem of startupProblems) console.error(`- ${problem}`);
    process.exit(1);
  }
  const dbPath = process.env.PAM_DB_PATH ?? 'pam.db';
  const store = new ContactStore(dbPath);
  // AB#FIX-03, criterion 1 (TPL-01 to TPL-05): the alert templates are loaded when missing, on every start (no duplicates).
  seedEmailTemplates(dbPath);
  if (demoTablesEmpty(dbPath)) {
    seedDemoData(dbPath);
    seedDemoGrantDetails(dbPath);
  }
  // AB#PAM-10, criterion 1 and 4 (FR-JOB-01): PAM_SCHEDULER "true" runs PAM's jobs on schedule inside this process. Otherwise nothing
  // runs on its own (the jobs stay available as their npm commands for an external scheduler).
  if (isSchedulerEnabled(process.env)) startPamScheduler(dbPath, process.env);
  const port = Number(process.env.PORT ?? 3000);
  logEvent('info', 'server.started', { port });
  createServer(store).listen(port);
}
