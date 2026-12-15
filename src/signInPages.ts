import { homeShell, htmlPage } from './layout';
import { EVENT_LABELS, RESULT_LABELS } from './signIn';
import type { SignInEventRow } from './signIn';

// AC2, AC1/AC3 and FR-MGT-06: the sign-in pages (no access, sign-in failed, User Logins). They are kept apart from signIn.ts,
// which holds the sign-in logic and the record of sign-ins and sign-outs, so that the record can be loaded without the page shell.
// The "no access" page is defined in signIn.ts (AC2) and re-exported here for existing imports.
export { noAccessPage } from './signIn';

const escapeText = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// AC1/AC3: the page shown when SSO or the sign-in callback reports a failed sign-in; the user can try again.
export function signInFailedPage(nextPath: string): string {
  const body = `<main><h1>Sign in failed</h1><p>PAM could not sign you in.</p><p><a href="${escapeText(nextPath)}">Try again</a></p></main>`;
  return htmlPage('Sign in failed', body, '');
}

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
