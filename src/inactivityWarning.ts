import { DatabaseSync } from 'node:sqlite';
import { smtpMailer } from './mailer';
import type { Mailer, OutgoingEmail } from './mailer';
import { isInactivityEmailsEnabled } from './featureFlags';
import { ensureLoginSchema, readSupportMailbox } from './signIn';
import { ensureUserAdminSchema, setUserStatus } from './userAdmin';
import { mailTargets, readMpaRoutingSettings } from './mpaRouting';

// AB#ST-029 (N-08): the system email "Account deactivation warning (30 days)". It is sent to an active PAM user who has had no
// successful sign-in for 30 days. It comes from the no-reply address with the display name "Post-Award Manager", is BCC'd to the
// PAM support mailbox, and greets the user by full name.
// Assumption: the inactivity emails switch is PAM_FEATURE_INACTIVITYEMAILS (off unless "true").
// Assumption: a user is warned on the run in which the last successful sign-in falls 30 days back (one day window per run).
// Assumption: a user with no recorded successful sign-in is not warned (no 30-day mark can be taken).
// Assumption: the body wording below is a placeholder until the full text is confirmed by the BA (N-08 [Confirm]).

const DAY_MS = 24 * 60 * 60 * 1000;
export const INACTIVITY_WARNING_DAYS = 30;
export const INACTIVITY_WARNING_SUBJECT = 'Post-Award Manager (PAM) Account Deactivation in 15 Days';
export const INACTIVITY_WARNING_SENDER_NAME = 'Post-Award Manager';

// AB#ST-030, criterion 1 (N-09): an account with no successful sign-in for this many days is deactivated and emailed.
export const ACCOUNT_DEACTIVATION_DAYS = 45;
// AB#ST-030, criterion 1 (N-09): subject of the "Account deactivated" email.
export const ACCOUNT_DEACTIVATED_SUBJECT = 'Post-Award Manager (PAM) Account Deactivated';

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export interface InactivityWarningUser {
  email: string;
  firstName: string;
  lastName: string;
}

// AB#ST-029, criterion 1 (N-08): the warning email. The greeting uses the user's full name (first and last name).
export function buildInactivityWarningEmail(
  user: InactivityWarningUser,
  to: string[],
  noReplyAddress: string,
  supportMailbox: string
): OutgoingEmail {
  if (noReplyAddress === '') throw new Error('MPA no-reply address is not configured.');
  if (supportMailbox === '') throw new Error('PAM support mailbox is not configured.');
  const fullName = `${user.firstName.trim()} ${user.lastName.trim()}`.replace(/\s+/g, ' ').trim();
  const greeting = `Hello ${fullName},`;
  const intro =
    'Your Post-Award Manager (PAM) account has not been used to sign in for 30 days. ' +
    'If you do not sign in to PAM within the next 15 days, your account will be deactivated.';
  const closing = `If you have questions, contact the PAM Support Team at ${supportMailbox}.`;
  const text = [greeting, '', intro, '', 'Sign in to PAM to keep your account active.', '', closing, '', 'Thank you,', 'PAM Support Team'].join(
    '\n'
  );
  const html = [
    `<p>${escapeHtml(greeting)}</p>`,
    `<p>${escapeHtml(intro)}</p>`,
    '<p>Sign in to PAM to keep your account active.</p>',
    `<p>${escapeHtml(closing)}</p>`,
    '<p>Thank you,<br>PAM Support Team</p>',
  ].join('');
  return {
    from: { name: INACTIVITY_WARNING_SENDER_NAME, email: noReplyAddress },
    to,
    cc: [],
    // AB#ST-029, criterion 1: the PAM support mailbox is BCC'd.
    bcc: [supportMailbox],
    subject: INACTIVITY_WARNING_SUBJECT,
    text,
    html,
    attachments: [],
  };
}

// AB#ST-029, criterion 1: active users whose last successful sign-in falls in the day that is `days` back (one run per day).
// The mark is inclusive: a last sign-in exactly `days` before the run qualifies.
// Only users with a saved name are returned, because the email greets them by full name.
function usersAtMark(db: DatabaseSync, now: Date, days: number): InactivityWarningUser[] {
  const cutoff = new Date(now.getTime() - days * DAY_MS).toISOString();
  const windowStart = new Date(now.getTime() - (days + 1) * DAY_MS).toISOString();
  const rows = db
    .prepare(
      `SELECT u.user_email AS email, u.first_name AS firstName, u.last_name AS lastName
       FROM PAM_APP_USER u
       JOIN pam_login_event l
         ON LOWER(TRIM(l.user_email)) = LOWER(TRIM(u.user_email)) AND l.event = 'sign_in' AND l.result = 'success'
       WHERE u.status = 'active'
       GROUP BY u.user_email, u.first_name, u.last_name
       HAVING MAX(l.occurred_at) >= ? AND MAX(l.occurred_at) <= ?
       ORDER BY u.user_email`
    )
    .all(windowStart, cutoff) as unknown as { email: string; firstName: string; lastName: string }[];
  return rows
    .map((r) => ({ email: String(r.email), firstName: String(r.firstName), lastName: String(r.lastName) }))
    .filter((u) => u.firstName.trim() !== '' && u.lastName.trim() !== '');
}

// AB#ST-029, criterion 1: sends the 30-day deactivation warning to each qualifying user. Nothing is sent while the inactivity emails
// switch is off. Returns the number of warnings sent. It is started by the `inactivity-warning` script (inactivityWarningCli.ts).
export async function sendInactivityWarnings(
  dbPath: string,
  env: Record<string, string | undefined> = process.env,
  mailer: Mailer = smtpMailer,
  now: Date = new Date()
): Promise<number> {
  if (!isInactivityEmailsEnabled(env)) return 0;
  const settings = readMpaRoutingSettings(env);
  const supportMailbox = readSupportMailbox(env);
  const db = new DatabaseSync(dbPath);
  let users: InactivityWarningUser[];
  try {
    ensureLoginSchema(db);
    ensureUserAdminSchema(db);
    users = usersAtMark(db, now, INACTIVITY_WARNING_DAYS);
  } finally {
    db.close();
  }
  let sent = 0;
  for (const user of users) {
    const to = mailTargets([user.email], settings);
    await mailer(buildInactivityWarningEmail(user, to, settings.noReplyAddress, supportMailbox));
    sent += 1;
  }
  return sent;
}

// AB#ST-030, criterion 1 (N-09): the system email "Account deactivated". It goes to the user whose account was deactivated for
// no sign-in. It comes from the no-reply address with the display name "Post-Award Manager", is BCC'd to the PAM support mailbox,
// and greets the user by full name.
// Assumption: the body wording below is a placeholder until the full text is confirmed by the BA (N-09 [Confirm]).
export function buildAccountDeactivatedEmail(
  user: InactivityWarningUser,
  to: string[],
  noReplyAddress: string,
  supportMailbox: string
): OutgoingEmail {
  if (noReplyAddress === '') throw new Error('MPA no-reply address is not configured.');
  if (supportMailbox === '') throw new Error('PAM support mailbox is not configured.');
  const fullName = `${user.firstName.trim()} ${user.lastName.trim()}`.replace(/\s+/g, ' ').trim();
  // Assumption: a user with no saved name is greeted by email address, so the notice is still sent.
  const greeting = `Hello ${fullName || user.email},`;
  const intro = `Your Post-Award Manager (PAM) account has been deactivated because it has not been used to sign in for ${ACCOUNT_DEACTIVATION_DAYS} days.`;
  const closing = `If you have questions, contact the PAM Support Team at ${supportMailbox}.`;
  const text = [greeting, '', intro, '', closing, '', 'Thank you,', 'PAM Support Team'].join('\n');
  const html = [
    `<p>${escapeHtml(greeting)}</p>`,
    `<p>${escapeHtml(intro)}</p>`,
    `<p>${escapeHtml(closing)}</p>`,
    '<p>Thank you,<br>PAM Support Team</p>',
  ].join('');
  return {
    from: { name: INACTIVITY_WARNING_SENDER_NAME, email: noReplyAddress },
    to,
    cc: [],
    bcc: [supportMailbox],
    subject: ACCOUNT_DEACTIVATED_SUBJECT,
    text,
    html,
    attachments: [],
  };
}

// AB#ST-030, criterion 1 (N-09): active users whose last successful sign-in is at least `days` before the run (inclusive). Unlike
// usersAtMark there is no one-day window, so an account missed by an earlier run is still deactivated on a later run.
// Users with no recorded successful sign-in are not returned (no 45-day mark can be taken).
function usersInactiveSince(db: DatabaseSync, now: Date, days: number): InactivityWarningUser[] {
  const cutoff = new Date(now.getTime() - days * DAY_MS).toISOString();
  const rows = db
    .prepare(
      `SELECT u.user_email AS email, u.first_name AS firstName, u.last_name AS lastName
       FROM PAM_APP_USER u
       JOIN pam_login_event l
         ON LOWER(TRIM(l.user_email)) = LOWER(TRIM(u.user_email)) AND l.event = 'sign_in' AND l.result = 'success'
       WHERE u.status = 'active'
       GROUP BY u.user_email, u.first_name, u.last_name
       HAVING MAX(l.occurred_at) <= ?
       ORDER BY u.user_email`
    )
    .all(cutoff) as unknown as { email: string; firstName: string; lastName: string }[];
  return rows.map((r) => ({ email: String(r.email), firstName: String(r.firstName), lastName: String(r.lastName) }));
}

// AB#ST-030, criterion 1 (N-09): deactivates each active user with no successful sign-in for 45 days and emails the "Account
// deactivated" notice. Nothing is changed or sent while the inactivity emails switch is off. Returns the number of accounts deactivated.
// Retry-safe: the email is sent first and the account is deactivated only after the email is accepted by the mailer. If sending fails,
// the account stays active, so the next run selects it again and retries the email. Failures are collected so one bad address does not
// stop the other accounts; an error is thrown at the end when any account could not be notified.
// The user is deactivated through setUserStatus, which saves the status (so sign-in is refused) and records the change.
export async function deactivateInactiveAccounts(
  dbPath: string,
  env: Record<string, string | undefined> = process.env,
  mailer: Mailer = smtpMailer,
  now: Date = new Date()
): Promise<number> {
  if (!isInactivityEmailsEnabled(env)) return 0;
  const settings = readMpaRoutingSettings(env);
  const supportMailbox = readSupportMailbox(env);
  const db = new DatabaseSync(dbPath);
  let users: InactivityWarningUser[];
  try {
    ensureLoginSchema(db);
    ensureUserAdminSchema(db);
    users = usersInactiveSince(db, now, ACCOUNT_DEACTIVATION_DAYS);
  } finally {
    db.close();
  }
  let deactivated = 0;
  let failed = 0;
  for (const user of users) {
    const to = mailTargets([user.email], settings);
    // The email is built before anything is sent, so a configuration error leaves the account unchanged.
    const email = buildAccountDeactivatedEmail(user, to, settings.noReplyAddress, supportMailbox);
    try {
      await mailer(email);
    } catch {
      // Delivery failed: the account is left active so a later run retries the notice.
      failed += 1;
      continue;
    }
    setUserStatus(dbPath, user.email, 'inactive', now);
    deactivated += 1;
  }
  if (failed > 0) {
    throw new Error(`Account deactivated email could not be sent for ${failed} account(s); those accounts stay active and will be retried.`);
  }
  return deactivated;
}
