import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { htmlPage } from './layout';

// ST-001 (FR-GEN-01): sign-in is done by HHS single sign-on with the PIV card. The reverse proxy performs SSO and sets
// the trusted identity headers (see server.ts currentUser); this module holds the sign-in redirects, the "no access" page
// and the record of every sign-in and sign-out (FR-MGT-06). The other sign-in pages are in signInPages.ts.
// The only relative import is ./layout (no database or server code), so the tests can load this module directly.

const escapeMailboxText = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// AC2: the "no access" page, with the PAM support mailbox from configuration. The mailbox is escaped before output.
export function noAccessPage(supportMailbox: string): string {
  const mailboxValue = supportMailbox.trim();
  // The setting is checked at startup, so this only guards against a misconfigured caller.
  if (supportMailboxError(mailboxValue)) throw new Error('pam.support.mailbox is not configured.');
  const mailbox = `<p>Contact PAM support at <a href="mailto:${escapeMailboxText(mailboxValue)}">${escapeMailboxText(mailboxValue)}</a> for access.</p>`;
  const body = `<main><h1>No access</h1><p>You are signed in, but you do not have access to PAM. Your account may not exist or may be deactivated.</p>${mailbox}</main>`;
  return htmlPage('No access', body, '');
}

// Settings come from configuration, never from code.
// pam.support.mailbox -> PAM_SUPPORT_MAILBOX; SSO entry and exit points -> PAM_SSO_LOGIN_URL / PAM_SSO_LOGOUT_URL.
export function readSupportMailbox(env: Record<string, string | undefined> = process.env): string {
  return (env.PAM_SUPPORT_MAILBOX ?? '').trim();
}

export function readSsoLoginUrl(env: Record<string, string | undefined> = process.env): string {
  return (env.PAM_SSO_LOGIN_URL ?? '').trim();
}

export function readSsoLogoutUrl(env: Record<string, string | undefined> = process.env): string {
  return (env.PAM_SSO_LOGOUT_URL ?? '').trim();
}

// AB#FIX-08, criterion 1: PAM_TRUST_AZURE_AUTH=true reads the signed-in user from the headers Azure Container Apps adds after
// Microsoft sign-in. Only the value true turns it on; otherwise these headers are ignored.
export function isAzureAuthOn(env: Record<string, string | undefined> = process.env): boolean {
  return (env.PAM_TRUST_AZURE_AUTH ?? '').trim().toLowerCase() === 'true';
}

// AB#FIX-08, criterion 2: the email domain that may sign in (PAM_ALLOWED_EMAIL_DOMAIN, default neevsys.com), in lower case.
export function readAllowedEmailDomain(env: Record<string, string | undefined> = process.env): string {
  const domain = (env.PAM_ALLOWED_EMAIL_DOMAIN ?? '').trim().replace(/^@/, '').toLowerCase();
  return domain === '' ? 'neevsys.com' : domain;
}

// AB#FIX-08, criterion 2: the part of the email after "@" must equal the allowed domain (case-insensitive).
export function isAllowedEmailDomain(email: string, domain: string): boolean {
  const at = email.lastIndexOf('@');
  if (at < 0 || domain.trim() === '') return false;
  return email.slice(at + 1).trim().toLowerCase() === domain.trim().toLowerCase();
}

// Comma-separated list setting: each entry trimmed, blanks dropped.
function listSetting(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
}

// AB#FIX-08, criterion 3: emails listed in PAM_ADMIN_EMAILS (comma-separated), in lower case.
export function readAdminEmails(env: Record<string, string | undefined> = process.env): string[] {
  return listSetting(env.PAM_ADMIN_EMAILS).map((e) => e.toLowerCase());
}

// AB#FIX-08, criterion 3: the groups a new allowed user gets from PAM_DEFAULT_GROUPS (comma-separated), default ALL_USERS.
export function readDefaultGroups(env: Record<string, string | undefined> = process.env): string[] {
  const groups = listSetting(env.PAM_DEFAULT_GROUPS);
  return groups.length > 0 ? [...new Set(groups)] : ['ALL_USERS'];
}

const AZURE_EMAIL_SHAPE = /^[^\s@<>"'`,;]+@[^\s@<>"'`,;]+\.[^\s@<>"'`,;]+$/;

// AB#FIX-08, criterion 1: the value of one claim (typ) in the base64 JSON of X-MS-CLIENT-PRINCIPAL. Returns '' when absent or unreadable.
function azureClaim(encoded: string, typ: string): string {
  if (encoded === '' || encoded.length > 20_000) return '';
  try {
    const json = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8')) as { claims?: unknown };
    if (json === null || typeof json !== 'object' || !Array.isArray(json.claims)) return '';
    for (const claim of json.claims as unknown[]) {
      if (claim === null || typeof claim !== 'object') continue;
      const c = claim as { typ?: unknown; val?: unknown };
      if (c.typ === typ && typeof c.val === 'string') return c.val.slice(0, 254).trim();
    }
    return '';
  } catch {
    return '';
  }
}

export interface AzurePrincipal {
  email: string;
  displayName: string; // the "name" claim, '' when absent
}

// AB#FIX-08, criterion 1: the signed-in user from the two Azure headers. The email comes from X-MS-CLIENT-PRINCIPAL-NAME and the
// display name from the "name" claim of X-MS-CLIENT-PRINCIPAL. Returns undefined when the email is missing or not an email address.
export function azurePrincipalOf(rawEmail: string, rawPrincipal: string): AzurePrincipal | undefined {
  // Reject overlength values before any trimming or truncation, so a long header is never cut down to a valid-looking address.
  if (rawEmail.length > 254) return undefined;
  const email = rawEmail.trim();
  if (email.length > 254 || !AZURE_EMAIL_SHAPE.test(email)) return undefined;
  return { email, displayName: azureClaim(rawPrincipal, 'name') };
}

// AC1: the SSO login address is required, so every unauthenticated page request is sent to SSO. Checked at startup
// (server.ts). Returns the problem to report, or undefined when the setting is usable.
export function ssoLoginUrlError(loginUrl: string): string | undefined {
  if (loginUrl === '') return 'PAM_SSO_LOGIN_URL is not set. PAM needs the HHS single sign-on address to sign users in.';
  try {
    if (new URL(loginUrl).protocol === 'https:') return undefined;
  } catch {
    // fall through to the message below
  }
  return 'PAM_SSO_LOGIN_URL must be an absolute https address.';
}

// AC1: only a path on this site is returned to (no protocol-relative or absolute targets, no control characters).
export function safeReturnPath(raw: string | null | undefined): string {
  const path = (raw ?? '').slice(0, 2000);
  if (!path.startsWith('/') || path.startsWith('//') || path.startsWith('/\\')) return '/';
  if (/[\u0000-\u001f\u007f\\]/.test(path)) return '/';
  // The sign-in routes themselves are never a return target (avoids a redirect loop).
  if (path === '/sign-in' || path.startsWith('/sign-in?') || path === '/sign-out' || path.startsWith('/sign-out?')) return '/';
  return path;
}

// AC1: an unauthenticated user goes to SSO; SSO returns the user to /sign-in, which then sends them on to the page asked for.
export function ssoRedirectLocation(loginUrl: string, requestedPath: string): string {
  const callback = `/sign-in?next=${encodeURIComponent(safeReturnPath(requestedPath))}`;
  const separator = loginUrl.includes('?') ? '&' : '?';
  return `${loginUrl}${separator}returnTo=${encodeURIComponent(callback)}`;
}

// AC2 (pam.support.mailbox): the no access page always shows the PAM support mailbox, so PAM does not start without a usable one
// (checked at startup in server.ts). Returns the problem to report, or undefined when the setting is usable.
export function supportMailboxError(mailbox: string): string | undefined {
  if (mailbox === '') return 'PAM_SUPPORT_MAILBOX is not set. PAM needs the PAM support mailbox address for the no access page.';
  if (mailbox.length > 254 || !/^[^\s@<>"'`]+@[^\s@<>"'`]+\.[^\s@<>"'`]+$/.test(mailbox)) {
    return 'PAM_SUPPORT_MAILBOX must be an email address.';
  }
  return undefined;
}

// AC3 (FR-MGT-06): every sign-in (success, failed, no access) and every sign-out is recorded for the User Logins grid.
export type SignInEvent = 'sign_in' | 'sign_out';
export type SignInResult = 'success' | 'failed' | 'no_access';

export type SignInEventRow = {
  id: number;
  event: string;
  result: string;
  userEmail: string;
  occurredAt: string;
  sourceIp?: string | null;
  location?: string | null;
  browserInfo?: string | null;
  userUuid?: string | null;
  sessionUuid?: string | null;
  logoutReason?: string | null;
};

// AB#PAM-15, criterion 1 and 2: the details captured with a sign-in or sign-out event. Source IP and Browser Info come from the
// request; the Location of PAM is always "Portal".
export interface SignInDetails {
  sourceIp?: string;
  browserInfo?: string;
  logoutReason?: string;
}

// AC3 (FR-MGT-06): the rows of pam_login_event, newest first. This is the source the User Logins grid reads.
export function readSignInEvents(dbPath: string): SignInEventRow[] {
  const db = new DatabaseSync(dbPath);
  try {
    ensureLoginSchema(db);
    const rows = db
      .prepare(
        `SELECT id, event, result, user_email AS userEmail, occurred_at AS occurredAt, source_ip AS sourceIp, location,
                browser_info AS browserInfo, user_uuid AS userUuid, session_uuid AS sessionUuid, logout_reason AS logoutReason
         FROM pam_login_event ORDER BY id DESC`
      )
      .all();
    return rows as unknown as SignInEventRow[];
  } finally {
    db.close();
  }
}

// AB#PAM-15, criterion 1: the columns added to pam_login_event for the User Logins captured fields.
const LOGIN_EVENT_DETAIL_COLUMNS: Array<[string, string]> = [
  ['source_ip', 'TEXT'],
  ['location', 'TEXT'],
  ['browser_info', 'TEXT'],
  ['user_uuid', 'TEXT'],
  ['session_uuid', 'TEXT'],
  ['logout_reason', 'TEXT'],
];

// AB#ST-012: exported so the daily usage capture can create pam_login_event on first use.
// AB#PAM-15, criterion 1: databases created before the captured fields get the new columns added (existing rows keep NULL).
export function ensureLoginSchema(db: DatabaseSync): void {
  db.exec(`CREATE TABLE IF NOT EXISTS pam_login_event (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event TEXT NOT NULL,
    result TEXT NOT NULL,
    user_email TEXT NOT NULL,
    occurred_at TEXT NOT NULL
  )`);
  const existing = (db.prepare("SELECT name FROM pragma_table_info('pam_login_event')").all() as unknown as { name: string }[]).map(
    (c) => c.name
  );
  for (const [name, type] of LOGIN_EVENT_DETAIL_COLUMNS) {
    if (!existing.includes(name)) db.exec(`ALTER TABLE pam_login_event ADD COLUMN ${name} ${type}`);
  }
}

// AB#PAM-15, criterion 1: the stable User UUID of a user, derived from the normalised email (the same user always gets the same UUID).
export function userUuidFor(email: string): string {
  const hex = createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

// AB#ST-002, criterion 2 (FR-MGT-06): the labels of the User Logins grid, shared with the User Metrics grid.
export const EVENT_LABELS: Record<string, string> = { sign_in: 'Sign in', sign_out: 'Sign out' };
export const RESULT_LABELS: Record<string, string> = { success: 'Success', failed: 'Failed', no_access: 'No access' };

// AB#ST-011, criterion 1 (NFR-AUD-03): a sign-in or sign-out is captured as one row of pam_login_event (the event, its result,
// the user and the time in UTC). server.ts calls this from the sign-in and sign-out handlers.
// AB#PAM-15, criterion 1: a sign-in also stores Source IP, Location "Portal", Browser Info, User UUID and a new Session UUID.
// AB#PAM-15, criterion 2: a session that times out is recorded as a sign-out with the logout reason SESSION_EXPIRATION.
export function recordSignInEvent(
  dbPath: string,
  event: SignInEvent,
  result: SignInResult,
  userEmail: string,
  now: Date = new Date(),
  details: SignInDetails = {}
): void {
  const db = new DatabaseSync(dbPath);
  try {
    ensureLoginSchema(db);
    const email = userEmail.slice(0, 254);
    const sessionUuid = event === 'sign_in' ? randomUUID() : null;
    db.prepare(
      `INSERT INTO pam_login_event (event, result, user_email, occurred_at, source_ip, location, browser_info, user_uuid, session_uuid, logout_reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      event,
      result,
      email,
      now.toISOString(),
      (details.sourceIp ?? '').slice(0, 254) || null,
      'Portal',
      (details.browserInfo ?? '').slice(0, 254) || null,
      email.trim() === '' ? null : userUuidFor(email),
      sessionUuid,
      details.logoutReason ?? null
    );
    // AB#PAM-11, criterion 1: a successful sign-in sets the user's last login time and adds one to the login count.
    if (event === 'sign_in' && result === 'success') recordUserLogin(db, userEmail, now);
  } finally {
    db.close();
  }
}

// AB#PAM-11, criterion 1: updates PAM_APP_USER.last_login_at and login_count for the signed-in user (parameterized). Does
// nothing when the user table or its login columns do not exist yet (they are added by ensureUserAdminSchema).
function recordUserLogin(db: DatabaseSync, userEmail: string, now: Date): void {
  const columns = (db.prepare("SELECT name FROM pragma_table_info('PAM_APP_USER')").all() as unknown as { name: string }[]).map((c) => c.name);
  if (!columns.includes('last_login_at') || !columns.includes('login_count')) return;
  db.prepare('UPDATE PAM_APP_USER SET last_login_at = ?, login_count = login_count + 1 WHERE user_email = ?').run(
    now.toISOString(),
    userEmail.trim().toLowerCase()
  );
}

// AB#ST-003, criteria 3-4 (NFR-SEC-03, FR-GEN-01): sessions live only in the sessions table. Every read and write goes through
// the database, so a new connection or a restarted server sees the same sessions. Columns: id (the session id), user (the
// signed-in user's email), created and last_activity (milliseconds since the epoch).
export function ensureSessionSchema(db: DatabaseSync): void {
  db.exec(`CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user TEXT NOT NULL,
    created INTEGER NOT NULL,
    last_activity INTEGER NOT NULL
  )`);
}

// AB#ST-003, criterion 4: updates the last activity of the session; when the row is missing, it is created. Returns the last
// activity before this call, or undefined when the row was just created (a new session).
export function touchSession(dbPath: string, id: string, user: string, now: number = Date.now()): number | undefined {
  const db = new DatabaseSync(dbPath);
  try {
    ensureSessionSchema(db);
    const row = db.prepare('SELECT last_activity AS lastActivity FROM sessions WHERE id = ?').get(id) as unknown as
      | { lastActivity: number }
      | undefined;
    if (row === undefined) {
      db.prepare('INSERT INTO sessions (id, user, created, last_activity) VALUES (?, ?, ?, ?)').run(id, user, now, now);
      return undefined;
    }
    db.prepare('UPDATE sessions SET last_activity = ? WHERE id = ?').run(now, id);
    return Number(row.lastActivity);
  } finally {
    db.close();
  }
}

// AB#ST-003, criterion 2: a successful sign-in starts a new session (replaces any earlier row for the same id).
export function startSession(dbPath: string, id: string, user: string, now: number = Date.now()): void {
  const db = new DatabaseSync(dbPath);
  try {
    ensureSessionSchema(db);
    db.prepare(
      `INSERT INTO sessions (id, user, created, last_activity) VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET user = excluded.user, created = excluded.created, last_activity = excluded.last_activity`
    ).run(id, user, now, now);
  } finally {
    db.close();
  }
}

// AB#ST-003, criteria 1-2: ends the session (sign-out, or the idle sign-out). The next request with a valid sign-in starts a new one.
export function endSession(dbPath: string, id: string): void {
  const db = new DatabaseSync(dbPath);
  try {
    ensureSessionSchema(db);
    db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
  } finally {
    db.close();
  }
}
