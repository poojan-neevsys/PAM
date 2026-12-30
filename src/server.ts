import http from 'node:http';
import https from 'node:https';
import { TLS_MIN_VERSION, fipsModeError, isForwardedHttps, platformTerminatesTls, readTlsFiles, transportConfigError } from './transportSecurity';
import { isRecordPagePath, recordUserActivity } from './userActivity';
import { applySavedSettings } from './settings';
import { loadRepoEnvFile } from './envFile';
import { isSchedulerEnabled, startPamScheduler } from './pamScheduler';
import { smtpMailer } from './mailer';
import type { Mailer } from './mailer';
import { ContactStore } from './contactStore';
import { demoTablesEmpty, seedDemoData, seedDemoGrantDetails, seedEmailTemplates } from './seed';
import { testModeStartupError } from './featureFlags';
import { unconfiguredUpstreamClient } from './upstreamWriteback';
import type { UpstreamClient } from './upstreamWriteback';
import { sendStaticFile } from './staticFiles';
import { SESSION_IDLE_MS, setDataFreshnessSource, setNavContextSource } from './layout';
import { dataFreshnessText, readDataLoadedAtSetting } from './dataFreshness';
import { endSession, isAzureAuthOn, readSsoLoginUrl, readSupportMailbox, recordSignInEvent, ssoLoginUrlError, ssoRedirectLocation, supportMailboxError, touchSession } from './signIn';
import { noAccessPage } from './signInPages';
import { errorText, healthReport, logEvent, recordRepeatedError, withEmailFailureAlerts } from './opsMonitoring';
import { allowedGroups, currentGroups, currentUser, hasActivePamAccount, hasValidCsrfToken, isSameSiteRequest, navContextFor, navContextStorage, recordSignInOutcome, requestAccess, resolveAccess, sessionKey, signInDetailsFor } from './routes/access';
import { adminRoutes } from './routes/admin';
import { authRoutes } from './routes/auth';
import { contactRoutes } from './routes/contacts';
import { NEXT, RouteContext } from './routes/context';
import { emailRoutes } from './routes/email';
import { grantRoutes } from './routes/grants';
import { homeRoutes } from './routes/home';
import { managementRoutes } from './routes/management';
import { paymentDecisionRoutes } from './routes/paymentDecisions';
import { paymentInboxRoutes } from './routes/paymentInboxes';
import { paymentRoutes } from './routes/payments';
import { paymentUpdateRoutes } from './routes/paymentUpdates';
import { recipientRoutes } from './routes/recipients';
import { reportRoutes } from './routes/reports';
import { savedFilterRoutes } from './routes/savedFilters';

setNavContextSource(() => navContextStorage.getStore());

// AB#ST-007, criterion 1 (FR-GEN-07): every page shows the freshness line from pam.dataLoadedAt (PAM_DATA_LOADED_AT).
setDataFreshnessSource(() => dataFreshnessText({ PAM_DATA_LOADED_AT: readDataLoadedAtSetting() }));

// Page routes, tried in this order after the sign-in check.
const PAGE_ROUTES = [adminRoutes, savedFilterRoutes, homeRoutes, paymentRoutes, paymentInboxRoutes, paymentUpdateRoutes, paymentDecisionRoutes, grantRoutes, emailRoutes, recipientRoutes, contactRoutes, managementRoutes, reportRoutes];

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

      // Shared stylesheet and fonts used by every page.
      if (sendStaticFile(req, res, url.pathname)) return;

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

      const ctx: RouteContext = { req, res, url, send, store, mailer, upstream };
      if ((await authRoutes(ctx)) !== NEXT) return;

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
          // AB#PAM-15, criterion 2: the timed-out session is recorded as a sign-out with the logout reason SESSION_EXPIRATION.
          recordSignInEvent(store.path, 'sign_out', 'success', user.email, new Date(now), {
            ...signInDetailsFor(req),
            logoutReason: 'SESSION_EXPIRATION',
          });
          endSession(store.path, sessionKey(user.email));
          if (req.method === 'GET' || req.method === 'HEAD') return send(302, '', { Location: '/sign-out?expired=1' });
          return send(401, 'Your session has ended. Sign in again.');
        }
        // AB#FIX-08, criterion 3: an Azure user who reaches a protected page directly has signed in too, so the sign-in is recorded
        // here (once per session, see recordSignInOutcome).
        if (isAzureAuthOn()) {
          recordSignInOutcome(store.path, user.email, hasActivePamAccount(req) ? 'success' : 'no_access', previous === undefined, req);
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

      for (const route of PAGE_ROUTES) if ((await route(ctx)) !== NEXT) return;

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
  // runs on its own (the jobs stay available as their npm commands for an external scheduler). It starts once PAM is listening.
  const port = Number(process.env.PORT ?? 3000);
  logEvent('info', 'server.started', { port });
  createServer(store).listen(port, () => {
    if (isSchedulerEnabled(process.env)) startPamScheduler(dbPath, process.env);
  });
}
