import { DatabaseSync } from 'node:sqlite';
import { homeShell, htmlPage } from './layout';

// ST-001 (FR-GEN-01): sign-in is done by HHS single sign-on with the PIV card. The reverse proxy performs SSO and sets
// the trusted identity headers (see server.ts currentUser); this module holds the sign-in redirects, the "no access"
// page and the record of every sign-in and sign-out (FR-MGT-06).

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

const escapeText = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// AC2 (pam.support.mailbox): the no access page always shows the PAM support mailbox, so PAM does not start without a usable one
// (checked at startup in server.ts). Returns the problem to report, or undefined when the setting is usable.
export function supportMailboxError(mailbox: string): string | undefined {
  if (mailbox === '') return 'PAM_SUPPORT_MAILBOX is not set. PAM needs the PAM support mailbox address for the no access page.';
  if (mailbox.length > 254 || !/^[^\s@<>"'`]+@[^\s@<>"'`]+\.[^\s@<>"'`]+$/.test(mailbox)) {
    return 'PAM_SUPPORT_MAILBOX must be an email address.';
  }
  return undefined;
}

// AC2: the "no access" page, with the PAM support mailbox from configuration. The mailbox is escaped before output.
export function noAccessPage(supportMailbox: string): string {
  const mailboxValue = supportMailbox.trim();
  // The setting is checked at startup, so this only guards against a misconfigured caller.
  if (supportMailboxError(mailboxValue)) throw new Error('pam.support.mailbox is not configured.');
  const mailbox = `<p>Contact PAM support at <a href="mailto:${escapeText(mailboxValue)}">${escapeText(mailboxValue)}</a> for access.</p>`;
  const body = `<main><h1>No access</h1><p>You are signed in, but you do not have access to PAM. Your account may not exist or may be deactivated.</p>${mailbox}</main>`;
  return htmlPage('No access', body, '');
}

// AC1/AC3: the page shown when SSO or the sign-in callback reports a failed sign-in; the user can try again.
export function signInFailedPage(nextPath: string): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const body = `<main><h1>Sign in failed</h1><p>PAM could not sign you in.</p><p><a href="${esc(nextPath)}">Try again</a></p></main>`;
  return htmlPage('Sign in failed', body, '');
}

// AC3 (FR-MGT-06): every sign-in (success, failed, no access) and every sign-out is recorded for the User Logins grid.
export type SignInEvent = 'sign_in' | 'sign_out';
export type SignInResult = 'success' | 'failed' | 'no_access';

export type SignInEventRow = { id: number; event: string; result: string; userEmail: string; occurredAt: string };

// AC3 (FR-MGT-06): the rows of pam_login_event, newest first. This is the source the User Logins grid reads.
export function readSignInEvents(dbPath: string): SignInEventRow[] {
  const db = new DatabaseSync(dbPath);
  try {
    ensureLoginSchema(db);
    const rows = db
      .prepare('SELECT id, event, result, user_email AS userEmail, occurred_at AS occurredAt FROM pam_login_event ORDER BY id DESC')
      .all();
    return rows as unknown as SignInEventRow[];
  } finally {
    db.close();
  }
}

// AB#ST-012: exported so the daily usage capture can create pam_login_event on first use.
export function ensureLoginSchema(db: DatabaseSync): void {
  db.exec(`CREATE TABLE IF NOT EXISTS pam_login_event (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event TEXT NOT NULL,
    result TEXT NOT NULL,
    user_email TEXT NOT NULL,
    occurred_at TEXT NOT NULL
  )`);
}

// AB#ST-002, criterion 2 (FR-MGT-06): the labels of the User Logins grid, shared with the User Metrics grid.
export const EVENT_LABELS: Record<string, string> = { sign_in: 'Sign in', sign_out: 'Sign out' };
export const RESULT_LABELS: Record<string, string> = { success: 'Success', failed: 'Failed', no_access: 'No access' };

// AC3 (FR-MGT-06): the User Logins grid, newest first, built from the rows of pam_login_event. Every value is escaped.
export function userLoginsPage(rows: SignInEventRow[]): string {
  const bodyRows = rows
    .map(
      (r) =>
        `<tr><td>${escapeText(r.occurredAt)}</td><td>${escapeText(r.userEmail)}</td>` +
        `<td>${escapeText(EVENT_LABELS[r.event] ?? r.event)}</td><td>${escapeText(RESULT_LABELS[r.result] ?? r.result)}</td></tr>`
    )
    .join('');
  const empty = rows.length === 0 ? '<p>No sign-ins or sign-outs have been recorded.</p>' : '';
  const table =
    '<table><caption>User Logins</caption><thead><tr>' +
    '<th scope="col">Date and time (UTC)</th><th scope="col">User</th><th scope="col">Event</th><th scope="col">Result</th>' +
    `</tr></thead><tbody>${bodyRows}</tbody></table>`;
  return homeShell('User Logins', `<h1>User Logins</h1>${empty}${table}`, '');
}

export function recordSignInEvent(
  dbPath: string,
  event: SignInEvent,
  result: SignInResult,
  userEmail: string,
  now: Date = new Date()
): void {
  const db = new DatabaseSync(dbPath);
  try {
    ensureLoginSchema(db);
    db.prepare('INSERT INTO pam_login_event (event, result, user_email, occurred_at) VALUES (?, ?, ?, ?)').run(
      event,
      result,
      userEmail.slice(0, 254),
      now.toISOString()
    );
  } finally {
    db.close();
  }
}
