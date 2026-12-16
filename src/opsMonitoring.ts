import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { smtpMailer } from './mailer';
import type { Mailer } from './mailer';
import { readMpaRoutingSettings } from './mpaRouting';
import { readJobAlertReceivers } from './jobFailureEmail';

// AB#ST-031 (NFR-MNT-03): logging, health check and support alerts.
// Assumption: the support team receives the alerts at the JOB_ALERT_RECEIVERS addresses (the same list as the job failure email).
// Assumption: the alert email is sent from the no-reply address, through the same SMTP mailer as the other system emails.

export type LogLevel = 'info' | 'warn' | 'error';
export type LogFields = Record<string, string | number | boolean | null>;

// AB#ST-031, criterion 1: one structured (JSON) log line per event. Info and warn go to stdout, errors to stderr. Callers pass
// only operational fields (no passwords, tokens, addresses or other personal data).
export function logEvent(level: LogLevel, event: string, fields: LogFields = {}): void {
  const line = JSON.stringify({ time: new Date().toISOString(), level, event, ...fields }) + '\n';
  if (level === 'error') process.stderr.write(line);
  else process.stdout.write(line);
}

// Error text for logs and alerts (never a stack trace).
export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export interface HealthReport {
  status: 'ok' | 'unavailable';
  checks: { database: 'ok' | 'error' };
  uptimeSeconds: number;
  timestamp: string;
}

// True when the PAM database answers a trivial query. A missing file is not created here: it is reported as unavailable.
function databaseReachable(dbPath: string): boolean {
  if (!existsSync(dbPath)) return false;
  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync(dbPath);
    db.prepare('SELECT 1 AS ok').get();
    return true;
  } catch {
    return false;
  } finally {
    db?.close();
  }
}

// AB#ST-031, criterion 1: the application health status. It shows only the status, the database check and the uptime.
export function healthReport(dbPath: string, now: Date = new Date()): HealthReport {
  const database = databaseReachable(dbPath);
  return {
    status: database ? 'ok' : 'unavailable',
    checks: { database: database ? 'ok' : 'error' },
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: now.toISOString(),
  };
}

// Alert rules. Assumption: an alert of one kind is repeated at most once per ALERT_COOLDOWN_MS, and "repeated errors" means
// REPEATED_ERROR_THRESHOLD errors of one kind within REPEATED_ERROR_WINDOW_MS.
export const ALERT_COOLDOWN_MS = 15 * 60_000;
export const REPEATED_ERROR_THRESHOLD = 5;
export const REPEATED_ERROR_WINDOW_MS = 10 * 60_000;

const lastAlertAt = new Map<string, number>();
const errorTimes = new Map<string, number[]>();

// AB#ST-031, criterion 2: sends one alert email to the support team. Returns false (nothing sent) when no receiver or no
// no-reply address is configured.
export async function sendSupportAlert(
  kind: string,
  summary: string,
  details: string[],
  env: Record<string, string | undefined> = process.env,
  mailer: Mailer = smtpMailer
): Promise<boolean> {
  const to = readJobAlertReceivers(env);
  const from = readMpaRoutingSettings(env).noReplyAddress;
  if (to.length === 0 || from === '') {
    logEvent('warn', 'alert.not_sent', { alert: kind, reason: 'support alert receivers or no-reply address not configured' });
    return false;
  }
  const text = [
    'Hello,',
    '',
    'Post-Award Manager (PAM) has raised an alert for the support team.',
    '',
    `Alert: ${summary}`,
    ...details,
    `Time: ${new Date().toISOString()}`,
    '',
    'Thank you,',
    'PAM Support Team',
  ].join('\n');
  await mailer({
    from: { name: 'No Reply', email: from },
    to,
    cc: [],
    bcc: [],
    subject: `PAM alert: ${summary}`,
    text,
    attachments: [],
  });
  logEvent('info', 'alert.sent', { alert: kind });
  return true;
}

// Raises an alert unless one of the same kind was raised within ALERT_COOLDOWN_MS. The send is not awaited by the caller; a
// failed send is logged and never breaks the request or the job that raised it.
function raiseAlert(kind: string, summary: string, details: string[], now: number = Date.now()): void {
  const last = lastAlertAt.get(kind);
  if (last !== undefined && now - last < ALERT_COOLDOWN_MS) return;
  lastAlertAt.set(kind, now);
  sendSupportAlert(kind, summary, details).catch((e: unknown) => {
    logEvent('error', 'alert.failed', { alert: kind, error: errorText(e) });
  });
}

// AB#ST-031, criterion 2: counts one error of a kind. When REPEATED_ERROR_THRESHOLD of them happen within the window, an alert is
// raised for the support team.
export function recordRepeatedError(kind: string, now: number = Date.now()): void {
  const recent = (errorTimes.get(kind) ?? []).filter((t) => now - t < REPEATED_ERROR_WINDOW_MS);
  recent.push(now);
  errorTimes.set(kind, recent);
  if (recent.length >= REPEATED_ERROR_THRESHOLD) {
    raiseAlert(
      `repeated-${kind}`,
      `Repeated errors (${kind})`,
      [`Errors: ${recent.length} in the last ${REPEATED_ERROR_WINDOW_MS / 60_000} minutes.`],
      now
    );
  }
}

// AB#ST-031, criterion 2: wraps the mailer. A failed email is logged and raises an alert for the support team; the error is still
// thrown to the caller, so the existing behaviour of each send is kept.
export function withEmailFailureAlerts(mailer: Mailer): Mailer {
  return async (mail) => {
    try {
      await mailer(mail);
    } catch (e) {
      const message = errorText(e);
      logEvent('error', 'email.failed', { error: message });
      raiseAlert('email-failure', 'Email failure', [`Error: ${message}`]);
      throw e;
    }
  };
}

// AB#ST-031, criterion 2: the mailer used by every scheduled job (nightly chain, daily MPA notifications, job failure email).
// Wrapping it here means a failed scheduled email raises the same email-failure alert as a failed request email.
export const scheduledJobMailer: Mailer = withEmailFailureAlerts(smtpMailer);
