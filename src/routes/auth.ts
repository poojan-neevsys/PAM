import { recordUserAccount } from '../userMetrics';
import { homeShell, htmlPage } from '../layout';
import { endSession, isAzureAuthOn, readSsoLogoutUrl, readSupportMailbox, recordSignInEvent, safeReturnPath, startSession, touchSession } from '../signIn';
import { noAccessPage, signInFailedPage } from '../signInPages';
import { currentGroups, currentUser, hasActivePamAccount, recordSignInOutcome, sessionKey, signInDetailsFor } from './access';
import { NEXT, RouteContext, escHtml } from './context';

export async function authRoutes({ req, url, send, store }: RouteContext): Promise<unknown> {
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
      recordSignInEvent(store.path, 'sign_in', 'failed', user?.email ?? '', new Date(), signInDetailsFor(req));
      return send(401, signInFailedPage(next));
    }
    // AC2: signed in without an active PAM account (missing or deactivated) shows the "no access" page.
    // AB#ST-002, criterion 1 (BR-MET-02): the account and its license groups are recorded at each sign-in, for User Metrics.
    const active = hasActivePamAccount(req);
    recordUserAccount(store.path, user.email, [...currentGroups(req)], active);
    // AB#ST-003, criteria 1-4: the sign-in creates the session row when it is missing (touchSession), then starts it afresh.
    const newSession = touchSession(store.path, sessionKey(user.email), user.email) === undefined;
    if (!active) {
      recordSignInOutcome(store.path, user.email, 'no_access', newSession, req);
      return send(403, noAccessPage(readSupportMailbox()));
    }
    recordSignInOutcome(store.path, user.email, 'success', newSession, req);
    // AB#ST-003, criterion 1: a new sign-in starts a new idle session.
    startSession(store.path, sessionKey(user.email), user.email);
    return send(303, '', { Location: next });
  }

  // AB#PAM-16, criteria 2 and 4 (R-28): Profile, a read-only page of the signed-in user's own name, email and PAM groups. The
  // route policy (access.ts, ALL_USERS_PAGES) lets any signed-in user open it; the page never reads another user's details.
  if (req.method === 'GET' && url.pathname === '/profile') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    const groups = [...currentGroups(req)].sort();
    const groupList = groups.length === 0
      ? '<p>No PAM groups.</p>'
      : `<ul>${groups.map((g) => `<li>${escHtml(g)}</li>`).join('')}</ul>`;
    const body =
      `<main><h1>Profile</h1><section class="card"><h2>Your details</h2>` +
      `<dl><dt>Name</dt><dd>${escHtml(user.name)}</dd><dt>Email</dt><dd>${escHtml(user.email)}</dd>` +
      `<dt>PAM groups</dt><dd>${groupList}</dd></dl></section></main>`;
    return send(200, homeShell('Profile', body));
  }

  if (req.method === 'GET' && url.pathname === '/sign-out') {
    const user = currentUser(req);
    // AB#PAM-15, criterion 2: an idle sign-out is sent here by the idle check in server.ts (expired=1), which has already recorded
    // the sign-out with the reason SESSION_EXPIRATION; only a user's own sign-out is recorded here.
    if (url.searchParams.get('expired') !== '1') recordSignInEvent(store.path, 'sign_out', 'success', user?.email ?? '');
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

  return NEXT;
}
