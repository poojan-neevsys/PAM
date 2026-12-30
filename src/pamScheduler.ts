import { MAILBOX_POLL_JOB, easternInstantOnDay, readLastJobRuns, rerunNightlyJob, runIfJobFree, runNightlyChain, sleepUntil, writeLogRow } from './nightlyChain';
import { zonedDate } from './alertMetricsSnapshot';
import {
  pollMpaDecisionMailboxOnce,
  pollMpaMailboxOnce,
  readMpaDecisionMailboxDirectory,
  readMpaMailboxSettings,
  runMpaMailboxListener,
} from './mpaMailboxListener';
import type { MpaMailboxPollResult, MpaMailboxSettings } from './mpaMailboxListener';
import { logEvent } from './opsMonitoring';
import { retryPendingDecisionEmails } from './mpaDecision/outbox';

// AB#PAM-10, criterion 1 (FR-JOB-01, PF-09): when PAM_SCHEDULER is "true", the server runs PAM's jobs itself, in the same process
// as the web application. The nightly chain starts at 11:00 PM Eastern and runs its steps at their own Eastern times (alert refresh
// 3:00 AM, inactivity checks 5:00 and 5:15 AM, usage capture 5:30 AM, alert metrics 6:15 AM, MPA payment notifications 8:00 AM).
// Each step keeps its own on/off switch (nightlyChain.ts). When PAM_SCHEDULER is not "true", nothing here starts (criterion 4).
// AB#PAM-10, criterion 2 (FR-JOB-06): the MPA mailbox listener polls every PAM_MPA_MAILBOX_POLL_SECONDS while PAM runs.
// Assumption: a start in the middle of the night does not run the steps whose time has passed; the chain of the coming 11:00 PM runs.

// Eastern start time of the nightly chain.
export const NIGHTLY_CHAIN_START_ET = '23:00';
// AB#PAM-10, criterion 3: the mailbox poll's job lock lapses after this long, so a poll that crashed does not block polling for hours.
// Assumption: a poll of both mailbox folders finishes well within ten minutes.
const MAILBOX_POLL_LOCK_LEASE_MS = 10 * 60 * 1000;
export { MAILBOX_POLL_JOB };
const NIGHTLY_CHAIN_CODE = 'NIGHTLY_CHAIN';
const ALERT_REFRESH_CODE = 'ALERT_REFRESH';
// AB#R-71, criterion 2: waiting emails are sent again every 5 minutes.
const WAITING_EMAILS_CODE = 'WAITING_EMAILS';
const WAITING_EMAIL_RETRY_MS = 5 * 60 * 1000;

// AB#PAM-10, criterion 1: PAM_SCHEDULER is on only when set to "true" (the same reading as the other feature switches).
export function isSchedulerEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.PAM_SCHEDULER?.trim().toLowerCase() === 'true';
}

// AB#PAM-10, criterion 3: a job never runs twice at once in this process. A run that is due while the job is still running is
// skipped and logged. Across processes the job lock of nightlyChain.ts and the mailbox file claims keep runs apart.
const jobsRunning = new Set<string>();

async function runOnce(code: string, task: () => Promise<void>): Promise<void> {
  if (jobsRunning.has(code)) {
    logEvent('info', 'job.skipped', { job: code });
    return;
  }
  jobsRunning.add(code);
  try {
    await task();
  } catch {
    // Each step's failure is logged by the chain or the poll; the scheduler keeps running.
  } finally {
    jobsRunning.delete(code);
  }
}

// AB#PAM-10, criterion 1: the next instant the "HH:MM" Eastern time is due, strictly after now. A time that has just passed is due on
// the next Eastern calendar day (counted by date, so no daylight saving change skips or repeats a day).
export function nextDailyInstant(now: Date, scheduledAt: string): Date {
  const today = easternInstantOnDay(now, scheduledAt);
  if (today.getTime() > now.getTime()) return today;
  return easternInstantOnDay(now, scheduledAt, 1);
}

// Runs the job at each Eastern time of the day. The next run is planned as soon as one fires, so a long run does not delay it.
function scheduleDaily(scheduledAt: string, run: () => void): void {
  const planNext = (): void => {
    const dueAt = nextDailyInstant(new Date(), scheduledAt);
    setTimeout(() => {
      run();
      planNext();
    }, Math.max(0, dueAt.getTime() - Date.now()));
  };
  planNext();
}

// AB#PAM-10, criterion 2 and 3: one mailbox poll (intake folder and decision folder), logged to the data sync log with its counts only.
async function pollMailboxAndLog(
  dbPath: string,
  settings: MpaMailboxSettings,
  decisionDirectory: string,
  env: Record<string, string | undefined>
): Promise<void> {
  const started = new Date();
  let success = false;
  let counts: object | null = null;
  try {
    const intake: MpaMailboxPollResult = await pollMpaMailboxOnce(dbPath, settings, env);
    const decision: MpaMailboxPollResult | null =
      decisionDirectory !== '' ? await pollMpaDecisionMailboxOnce(dbPath, decisionDirectory, env) : null;
    success = intake.failed === 0 && (decision === null || decision.failed === 0);
    counts = { intake, decision };
  } catch {
    // Generic: file system and database details are not logged here.
    success = false;
  }
  writeLogRow(dbPath, MAILBOX_POLL_JOB, success, counts, started, new Date());
}

// AB#PAM-10, criterion 2 (FR-JOB-06): starts the mailbox listener at PAM_MPA_MAILBOX_POLL_SECONDS. Without a valid mailbox
// configuration the listener does not start (the error is logged without the configured values).
function startMailboxListener(dbPath: string, env: Record<string, string | undefined>): void {
  let read: MpaMailboxSettings | null = null;
  try {
    read = readMpaMailboxSettings(env);
  } catch {
    logEvent('error', 'job.not_started', { job: MAILBOX_POLL_JOB.code });
    return;
  }
  const settings: MpaMailboxSettings = read;
  const decisionDirectory = readMpaDecisionMailboxDirectory(env);
  runMpaMailboxListener(
    () =>
      runOnce(MAILBOX_POLL_JOB.code, async () => {
        // AB#PAM-10, criterion 3: the poll also takes the shared job lock, so polls of two app processes never overlap. A poll that finds
        // the lock held is skipped and logged.
        const ran = await runIfJobFree(dbPath, MAILBOX_POLL_JOB.code, MAILBOX_POLL_LOCK_LEASE_MS, () =>
          pollMailboxAndLog(dbPath, settings, decisionDirectory, env)
        );
        if (!ran) logEvent('info', 'job.skipped', { job: MAILBOX_POLL_JOB.code });
      }),
    settings.pollSeconds * 1000
  );
}

// The hosted app starts from the uploaded database file, which can be days old. When the last successful alert refresh was before today
// (Eastern), the refresh runs once now. It is logged like any run, so the Data load monitor shows it.
export async function refreshAlertsIfStale(dbPath: string, now: Date = new Date()): Promise<boolean> {
  const last = readLastJobRuns(dbPath).find((job) => job.code === ALERT_REFRESH_CODE)?.lastRun;
  if (last?.success === true && zonedDate(new Date(last.startedAt)) >= zonedDate(now)) return false;
  await rerunNightlyJob(dbPath, ALERT_REFRESH_CODE);
  return true;
}

// AB#PAM-10, criteria 1-3: starts PAM's own job schedule. Call once, when the server is listening, only when isSchedulerEnabled is true.
export function startPamScheduler(dbPath: string, env: Record<string, string | undefined> = process.env): void {
  // AB#PAM-10, criterion 1: the nightly chain at 11:00 PM Eastern. Its steps wait for their own Eastern times.
  scheduleDaily(NIGHTLY_CHAIN_START_ET, () => {
    void runOnce(NIGHTLY_CHAIN_CODE, async () => {
      await runNightlyChain(dbPath, undefined, () => new Date(), { waitUntil: sleepUntil });
    });
  });
  startMailboxListener(dbPath, env);
  // AB#R-71, criterion 2: waiting emails (decision, assignment and needs-routing) are sent again every 5 minutes. A run that is
  // due while the previous one is still running is skipped (runOnce), and each email is sent once (outbox.ts).
  setInterval(() => {
    void runOnce(WAITING_EMAILS_CODE, async () => {
      await retryPendingDecisionEmails(dbPath, undefined, env);
    });
  }, WAITING_EMAIL_RETRY_MS);
  void runOnce(ALERT_REFRESH_CODE, async () => {
    await refreshAlertsIfStale(dbPath);
  });
}
