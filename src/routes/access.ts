import http from 'node:http';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { NavContext } from '../layout';
import type * as UserAdmin from '../userAdmin';
import type * as SendEmail from '../SendEmail';
import type * as SignIn from '../signIn';
import type * as Context from './context';
import type { AzurePrincipal, SignInResult } from '../signIn';

// AB#PAM-11 (Dashboard Metrics tests load allowedGroups from this file): the server modules below are required on first use, the same
// rule as userMetrics.ts, so this file has no relative value import at load time (a .ts file loaded as ESM cannot resolve an import
// without its extension). The route policy can then be loaded and tested on its own. The group names below are the values of the same
// constants in layout.ts (MANAGEMENT_GROUPS, OGM_TECH_GROUP, ADMINISTRATOR_GROUP, USER_MANAGEMENT_GROUP, FEATURE_MPA_ROUTING_GROUP and
// the metrics feature groups); change both places together.
const OGM_TECH_GROUP = 'OGM_TECH_USERS';
const ADMINISTRATOR_GROUP = 'ADMINISTRATORS';
const USER_MANAGEMENT_GROUP = 'USER_MANAGEMENT';
const FEATURE_MPA_ROUTING_GROUP = 'FEATURE_MPA_ROUTING';
const COMBINED_METRICS_ALERTS_GROUP = 'FEATURE_METRICS_ALERTS';
const COMBINED_METRICS_USERS_GROUP = 'FEATURE_METRICS_USERS';
const USER_ADMIN_GROUPS: string[] = [ADMINISTRATOR_GROUP, USER_MANAGEMENT_GROUP];
const USER_METRICS_GROUPS: string[] = [OGM_TECH_GROUP];
const PAYMENT_REVIEW_INBOX_VIEW_GROUPS: string[] = [OGM_TECH_GROUP, FEATURE_MPA_ROUTING_GROUP];
const COMBINED_METRICS_GROUPS: string[] = [OGM_TECH_GROUP, COMBINED_METRICS_ALERTS_GROUP, COMBINED_METRICS_USERS_GROUP];
function userAdminModule(): typeof UserAdmin {
  return require('../userAdmin');
}
function sendEmailModule(): typeof SendEmail {
  return require('../SendEmail');
}
function signInModule(): typeof SignIn {
  return require('../signIn');
}
function contextModule(): typeof Context {
  return require('./context');
}

// AB#FIX-08, criterion 1: the Azure Container Apps sign-in headers of this request (see azurePrincipalOf in signIn.ts).
function azurePrincipal(req: http.IncomingMessage): AzurePrincipal | undefined {
  const hdr = (n: string) => {
    const v = req.headers[n];
    return Array.isArray(v) ? v[0] ?? '' : v ?? '';
  };
  return signInModule().azurePrincipalOf(hdr('x-ms-client-principal-name'), hdr('x-ms-client-principal'));
}

// ST-009 AC1: the signed-in user. Identity headers set by the authenticating reverse proxy are
// trusted only when PAM_TRUST_PROXY_AUTH=true (the proxy must strip client-supplied copies).
// There is no static fallback identity: without a per-request principal the request is refused.
// AB#FIX-08, criterion 1: with PAM_TRUST_AZURE_AUTH=true the user comes from the Azure headers instead, and the proxy headers are
// not read (so a client cannot supply them on Azure). Criterion 2 is checked in resolveAccess, so another domain gets "No access".
export function currentUser(req: http.IncomingMessage): { name: string; email: string } | undefined {
  if (signInModule().isAzureAuthOn()) {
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
  if (!sendEmailModule().isValidAddress(email) || name === '') return undefined;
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

export const requestAccess = new WeakMap<http.IncomingMessage, RequestAccess>();

// AB#ST-055, criterion 1 (TR-INT-01): the signed-in identity (email, from HHS AMS SSO through the proxy) is mapped to its PAM user
// (PAM_APP_USER, matched by the normalised email). The PAM user's status and groups (PAM_APP_USER_GROUP) decide access. An identity
// with no PAM user record cannot be mapped, so it gets no access: proxy-supplied status and groups are not used for it.
// Fails closed: when the mapping cannot be read, the user has no access.
export function resolveAccess(req: http.IncomingMessage, dbPath: string): RequestAccess {
  const user = currentUser(req);
  if (!user) return { active: false, groups: new Set() };
  try {
    const signIn = signInModule();
    const userAdmin = userAdminModule();
    if (signIn.isAzureAuthOn()) {
      // AB#FIX-08, criterion 2: only the allowed email domain gets access; any other email has no access (the "No access" page).
      const principal = azurePrincipal(req);
      if (!principal || !signIn.isAllowedEmailDomain(principal.email, signIn.readAllowedEmailDomain())) {
        return { active: false, groups: new Set() };
      }
      // AB#FIX-08, criteria 3-4: the first time an allowed email signs in, its PAM user is created (an existing user, active or
      // deactivated, is never changed here). Emails in PAM_ADMIN_EMAILS get every role, feature and admin group.
      if (userAdmin.savedAccessFor(dbPath, principal.email) === undefined) {
        const isAdmin = signIn.readAdminEmails().includes(principal.email.toLowerCase());
        userAdmin.provisionSignedInUser(dbPath, {
          email: principal.email,
          displayName: principal.displayName,
          groups: isAdmin ? [...userAdmin.ADMIN_USER_GROUPS] : signIn.readDefaultGroups(),
          administrator: isAdmin,
        });
      }
    }
    const pamUser = userAdmin.savedAccessFor(dbPath, user.email);
    if (pamUser === undefined) return { active: false, groups: new Set() };
    return { active: pamUser.active, groups: new Set(pamUser.groups) };
  } catch {
    return { active: false, groups: new Set() };
  }
}

// ST-018: the groups of the signed-in user for this request (see resolveAccess).
export function currentGroups(req: http.IncomingMessage): Set<string> {
  return requestAccess.get(req)?.groups ?? new Set<string>();
}

// AB#ST-003, criteria 1-4 (NFR-SEC-03): sessions are kept in the sessions table only (signIn.ts), one session per signed-in user
// (the trusted identity, keyed by the normalised email). touchSession runs on every signed-in request. A session idle for
// SESSION_IDLE_MS is ended and the request is refused; the next request with a valid sign-in starts a new session.
export const sessionKey = (email: string) => email.trim().toLowerCase();

// AB#FIX-08, criterion 3 (FR-MGT-06): with Azure sign-in on, a user's sign-in is recorded once per session. The first request of a
// session creates its row (touchSession returns undefined), and that request records the sign-in. Sign-out ends the session, so
// the next sign-in is recorded again. Without Azure sign-in every sign-in is recorded (as before).
export function recordSignInOutcome(dbPath: string, email: string, result: SignInResult, newSession: boolean, req?: http.IncomingMessage): void {
  if (signInModule().isAzureAuthOn() && !newSession) return;
  signInModule().recordSignInEvent(dbPath, 'sign_in', result, email, new Date(), req ? signInDetailsFor(req) : {});
}

// AB#PAM-15, criterion 1: the Source IP (first address of X-Forwarded-For, else the connection's address) and the Browser Info
// (User-Agent header, cut to 254 characters) of a request. Both are stored with the sign-in and the sign-out of the user.
export function signInDetailsFor(req: http.IncomingMessage): { sourceIp: string; browserInfo: string } {
  const forwarded = req.headers['x-forwarded-for'];
  const forwardedText = Array.isArray(forwarded) ? forwarded[0] ?? '' : forwarded ?? '';
  const firstHop = forwardedText.split(',')[0]?.trim() ?? '';
  const agent = req.headers['user-agent'];
  return {
    sourceIp: (firstHop !== '' ? firstHop : req.socket?.remoteAddress ?? '').slice(0, 254),
    browserInfo: (Array.isArray(agent) ? agent[0] ?? '' : agent ?? '').slice(0, 254),
  };
}

// AB#ST-002, criteria 1-4: the top navigation needs the signed-in user, the groups and the request path of the request
// being served. AsyncLocalStorage holds them per request, so the shared page shells (layout.ts) need no extra arguments.
export const navContextStorage = new AsyncLocalStorage<NavContext>();

export function navContextFor(req: http.IncomingMessage): NavContext {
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
    userEmail: user?.email ?? '',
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
  // AB#PAM-12, criterion 4 (FR-GEN-09): the Grant Program, Program Office and Portfolio record pages open for every user who can see
  // the grids that link to them (RecordLinks.tsx), so they are read-only ALL_USERS pages like the grids.
  /^\/grant-programs$/,
  /^\/program-offices$/,
  /^\/portfolios$/,
  // AB#ST-028, criterion 1 (PERM-25): the Reports page lists every report with no row-level restriction (ALL_USERS).
  /^\/reports$/,
  // AB#ST-001, FR-RPT-01: the Assignment Alerts report (read-only page; its Edit Assignment action has its own policy).
  /^\/reports\/assignment-alerts$/,
  // AB#ST-003, FR-RPT-02: the Carryover Alerts report (read-only page, ALL_USERS).
  /^\/reports\/carryover-alerts$/,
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
  // AB#PAM-16, criteria 2 and 4 (R-28): Profile shows the signed-in user's own name, email and PAM groups (read-only, ALL_USERS).
  // The handler (routes/auth.ts) only ever reads the signed-in user, and a request with no signed-in user is refused like any page.
  /^\/profile$/,
];

// Assumption: PERM-01 does not map write actions to groups. Notes and email act on the user's own
// work and are open to ALL_USERS; contact and assignment editing is limited to the OGM role groups.
const OGM_EDIT_GROUPS = ['ROLE_GMS', 'ROLE_GMO', 'ROLE_PORTFOLIO_DIRECTOR', 'ROLE_GRANT_STAFF'];

// ST-001 AC2 (account status): only an active PAM user gets in (AB#ST-055: the status is the saved PAM user's, see resolveAccess).
// A signed-in identity with no PAM user record, or a deactivated one, gives the "no access" page. Group membership is checked
// by the route policy (403). The header below is no longer read for access decisions.
const PAM_ACCOUNT_STATUS_HEADER = 'x-pam-account-status';

// AB#ST-013, criterion 2: the account status for this request (saved status for managed users, see resolveAccess).
export function hasActivePamAccount(req: http.IncomingMessage): boolean {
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
  // AB#PAM-11, criteria 1-3 (N-03, FR-GDP-09): Edit Grantor Assignment for the ticked MGM grants (GET shows, POST saves); ALL_USERS,
  // refused by the handler while pam.feature.assignmentEdit is off and for grants that are not MGM.
  { method: 'GET', path: /^\/grants\/edit-assignments$/, groups: ['ALL_USERS'] },
  { method: 'POST', path: /^\/grants\/edit-assignments$/, groups: ['ALL_USERS'] },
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
  // AB#PAM-11, criterion 5 (N-02, FR-ADM): adding a grant program is for administrators (USER_ADMIN_GROUPS).
  { method: 'POST', path: /^\/admin\/grant-programs$/, groups: USER_ADMIN_GROUPS },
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

export function allowedGroups(method: string, pathname: string, search = ''): string[] {
  const isRead = method === 'GET' || method === 'HEAD';
  // AB#ST-002, criterion 1 (PERM-01): the Payment Requests Queue page, every query on it (tab, filter, sort, paging) and its
  // export are limited to FEATURE_MPA. A signed-in user outside that group is refused (403), not shown an empty queue.
  if (isRead && (pathname === '/payment-requests/export' || pathname === '/payment-requests')) return ['FEATURE_MPA'];
  // AB#ST-001 (FR-MGT-01, criterion 1): Alert Metrics is shown only to OGM Tech users (not ALL_USERS).
  if (isRead && pathname === '/alert-metrics') return [OGM_TECH_GROUP];
  // AB#PAM-11, criteria 1-2 (FR-MGT-01): Dashboard Metrics is shown only to the super users (OGM Tech users, the Management group).
  if (isRead && pathname === '/dashboard-metrics') return [OGM_TECH_GROUP];
  // AB#ST-021, criteria 1-2 (PERM-05) and AB#PAM-12, criterion 1: the User Logins page (inside User Metrics) is for administrators only
  // (USER_ADMIN_GROUPS); the server refuses other users (403 from the check in onRequest) even when requested directly. Grant Programs,
  // Program Offices and Portfolios are in ALL_USERS_PAGES below (AB#PAM-12, criterion 4).
  if (isRead && pathname === '/user-logins') {
    return USER_ADMIN_GROUPS;
  }
  // AB#ST-002, criterion 1 (FR-MGT-02) / AB#PAM-12, criterion 2: User Metrics is listed in Management for OGM Tech users only.
  if (isRead && pathname === '/user-metrics') return USER_METRICS_GROUPS;
  // AB#ST-013, criterion 1 (FR-ADM-01): User Administration is for administrators (read-only page here; changes are in ACTION_POLICY).
  if (isRead && pathname === '/admin/users') return USER_ADMIN_GROUPS;
  // AB#ST-014, criterion 1 (FR-ADM-02): Settings is for administrators (read-only page here; changes are in ACTION_POLICY).
  if (isRead && pathname === '/admin/settings') return USER_ADMIN_GROUPS;
  // AB#PAM-11, criterion 5 (N-02, FR-ADM): the Grant Programs screen on Administration is for administrators (the add is in ACTION_POLICY).
  if (isRead && pathname === '/admin/grant-programs') return USER_ADMIN_GROUPS;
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

// CSRF (AB#ST-020): a POST must come from this site (Origin/Referer host matches, or Sec-Fetch-Site says same-origin).
export function isSameSiteRequest(req: http.IncomingMessage): boolean {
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
export async function hasValidCsrfToken(req: http.IncomingMessage): Promise<boolean> {
  const user = currentUser(req);
  if (!user) return false;
  const header = req.headers[CSRF_HEADER];
  const fromHeader = Array.isArray(header) ? header[0] : header;
  let given: string | undefined = typeof fromHeader === 'string' && fromHeader !== '' ? fromHeader : undefined;
  if (given === undefined) {
    try {
      const context = contextModule();
      given = (await context.readBody(req, context.BODY_READ_LIMIT)).get(CSRF_FIELD) ?? undefined;
    } catch {
      return false;
    }
  }
  if (given === undefined || given === '') return false;
  const expected = Buffer.from(csrfTokenFor(user.email));
  const actual = Buffer.from(given);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
