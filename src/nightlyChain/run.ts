import { DatabaseSync } from 'node:sqlite';
import { sendJobFailureEmail } from '../jobFailureEmail';
import type { JobFailure } from '../jobFailureEmail';
import { logEvent, scheduledJobMailer } from '../opsMonitoring';
import { runExclusive } from './locks';
import { scheduledInstants } from './schedule';
import { DAILY_NOTIFICATIONS_STEP, MAILBOX_POLL_JOB, NIGHTLY_CHAIN_STEPS, NightlyChainStep } from './steps';
import { NightlyChainOptions, NightlyChainResult, ensureDataSyncLogSchema, isJobOn, writeLogRow } from './switches';

interface StepOutcome {
  success: boolean;
  // Error message of a failed run (empty when the run succeeded).
  error: string;
  endedAt: Date;
}

// Runs one step, logs its row in UPV2_LOG_DATASYNC and returns the outcome.
async function runStepAndLog(dbPath: string, step: NightlyChainStep, clock: () => Date): Promise<StepOutcome> {
  const start = clock();
  let success = false;
  let counts: object | null = null;
  let error = '';
  try {
    if (!step.run) throw new Error('Job has no implementation.');
    counts = await step.run(dbPath);
    success = true;
  } catch (e) {
    // The error text is not written to the log: it can contain database or mail details. It is returned so the failure
    // email can show it (AB#ST-031).
    success = false;
    counts = null;
    // AB#ST-031, criterion 1: a job may reject with a non-Error value; its text is still the error shown in the email.
    error = e instanceof Error ? e.message : String(e);
  }
  const end = clock();
  writeLogRow(dbPath, step, success, counts, start, end);
  return { success, error, endedAt: end };
}

// AB#ST-015, criteria 1-2: runs the steps in order, waits for each scheduled time when options.waitUntil is given, logs each
// step, and stops at the first failure. AB#ST-017, criterion 1: after a failure, only the independent steps still run.
export async function runNightlyChain(
  dbPath: string,
  steps: readonly NightlyChainStep[] = NIGHTLY_CHAIN_STEPS,
  clock: () => Date = () => new Date(),
  options: NightlyChainOptions = {}
): Promise<NightlyChainResult> {
  const completed: string[] = [];
  let failedJob: string | null = null;
  // AB#PAM-10, criterion 1: set when a dependent (not independent) step fails. Only then are the later dependent steps skipped;
  // a failed independent step is still reported (failedJob, exit code) but does not stop the steps that do not depend on it.
  let dependentFailed = false;
  // AB#ST-054, criterion 1: a job switched off by an administrator does not run at its scheduled time.
  const switchedOn = options.switchedOn ?? ((code: string) => isJobOn(dbPath, code));
  // AB#ST-031, criterion 2: the failure email goes through the alerting mailer, so a failed send alerts the support team.
  const notifyFailure =
    options.notifyFailure ?? ((failure: JobFailure) => sendJobFailureEmail(failure, process.env, scheduledJobMailer));
  const dueTimes = options.waitUntil ? scheduledInstants(steps, clock()) : null;
  for (let index = 0; index < steps.length; index++) {
    const step = steps[index];
    // AB#ST-020, criterion 1 (FR-JOB-07): a switched-off job does not run at its scheduled time (and is not logged as a run).
    if (!switchedOn(step.code)) continue;
    if (dependentFailed && !step.independent) continue;
    if (options.waitUntil && dueTimes) await options.waitUntil(dueTimes[index]);
    // AB#ST-020, criterion 4: the same job never overlaps itself (also with an admin re-run of it).
    // AB#ST-054, criterion 1 / ST-054-AC1: the switch is read again after the wait and after the lock is taken, so a job switched off
    // while it waited does not run. A skipped job is not logged as a run.
    const outcome = await runExclusive(dbPath, step.code, async () =>
      switchedOn(step.code) ? runStepAndLog(dbPath, step, clock) : null
    );
    if (outcome === null) continue;
    if (outcome.success) {
      completed.push(step.code);
    } else {
      if (failedJob === null) failedJob = step.code;
      if (!step.independent) dependentFailed = true;
      // AB#ST-031, criterion 2: a sync (scheduled job) failure is logged as a structured error and alerts the support team below.
      logEvent('error', 'job.failed', { job: step.code });
      // AB#ST-031, criterion 1 (N-10): each failed scheduled job sends the "Job failure" email. A failed send does not change
      // the result: the failure is still logged and the run reports it (the CLI exits non-zero).
      try {
        await notifyFailure({ code: step.code, name: step.name, failedAt: outcome.endedAt, error: outcome.error });
      } catch {
        // Mail details are not shown to the scheduler.
      }
    }
  }
  return { completed, failedJob };
}

// AB#ST-016, criterion 2 (FR-ADM-04): the job codes of the nightly chain (the only jobs an administrator can re-run).
// AB#PAM-14, criterion 6: the daily notifications are listed with the chain's jobs, though they run outside the chain.
export function isNightlyJobCode(code: string): boolean {
  return [...NIGHTLY_CHAIN_STEPS, DAILY_NOTIFICATIONS_STEP].some((step) => step.code === code);
}

// AB#ST-020, criterion 3 (FR-JOB-07): a run that repeats a period writes no duplicate data. The jobs that write data are
// idempotent: usage capture copies each source row once (NEXUS_* tables keyed by SOURCE_ID, INSERT OR IGNORE); the alert
// refresh recalculates the stored alerts from the current data; the overdue MPA notice is recorded once per request
// (OVERDUE_NOTIFIED_AT). The load jobs replace their table content in full (see upstreamFullRefresh), so a re-run leaves
// one copy of each row. Assumption: a pending-action MPA email is a notification, not stored data, so a repeated run of
// that step sends its email again.
// The message of the error a re-run throws when the job is switched off (the route answers with the "switched off" notice).
export const JOB_SWITCHED_OFF = 'Job is switched off.';

// AB#ST-016, criterion 2 (FR-ADM-04): re-runs one job of the nightly chain on its own, logs the run in UPV2_LOG_DATASYNC and
// returns whether it succeeded. Throws when the code is not a job of the chain, or when the job is switched off (AB#ST-020,
// criterion 1). A re-run that is requested while the job is running waits until that run has finished (AB#ST-020, criterion 4).
export async function rerunNightlyJob(dbPath: string, code: string, clock: () => Date = () => new Date()): Promise<boolean> {
  const step = [...NIGHTLY_CHAIN_STEPS, DAILY_NOTIFICATIONS_STEP].find((s) => s.code === code);
  if (!step) throw new Error('Unknown job.');
  // AB#ST-054, criterion 1: a job switched off (in the configuration or by an administrator) cannot be re-run. The switch is read
  // again once the job lock is held, so a switch-off that lands while a re-run waits stops this re-run.
  if (!isJobOn(dbPath, code)) throw new Error(JOB_SWITCHED_OFF);
  const outcome = await runExclusive(dbPath, code, async () => {
    if (!isJobOn(dbPath, code)) throw new Error(JOB_SWITCHED_OFF);
    return runStepAndLog(dbPath, step, clock);
  });
  // AB#PAM-12, criterion 4 (N-10): a failed re-run sends the same "Job failure" email to JOB_ALERT_RECEIVERS as a failed scheduled run.
  // A failed send does not change the result of the re-run.
  if (!outcome.success) {
    try {
      await sendJobFailureEmail(
        { code: step.code, name: step.name, failedAt: outcome.endedAt, error: outcome.error },
        process.env,
        scheduledJobMailer
      );
    } catch {
      // Mail details are not shown to the administrator.
    }
  }
  return outcome.success;
}

// AB#ST-027, criterion 2 (PERM-24): the audit table of admin re-runs (who re-ran which job, when, and whether it succeeded).
export function ensureJobRerunAuditSchema(db: DatabaseSync): void {
  db.exec(`
CREATE TABLE IF NOT EXISTS PAM_JOB_RERUN_AUDIT (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_code TEXT NOT NULL,
  success INTEGER NOT NULL CHECK (success IN (0, 1)),
  rerun_by TEXT NOT NULL,
  rerun_at TEXT NOT NULL
);
`);
}

// AB#ST-027, criterion 2 (PERM-24): writes one audit row for a completed re-run, with the signed-in administrator's email.
export function auditJobRerun(dbPath: string, code: string, actor: string, success: boolean, at: Date): void {
  const db = new DatabaseSync(dbPath);
  try {
    ensureJobRerunAuditSchema(db);
    db.prepare('INSERT INTO PAM_JOB_RERUN_AUDIT (job_code, success, rerun_by, rerun_at) VALUES (?, ?, ?, ?)').run(
      code,
      success ? 1 : 0,
      actor,
      at.toISOString()
    );
  } finally {
    db.close();
  }
}

export interface JobLastRun {
  startedAt: string;
  endedAt: string;
  success: boolean;
  // The counts the job logged; null when none were logged.
  counts: Record<string, unknown> | null;
  // AB#ST-016, criterion 1 (FR-ADM-04): the records written, taken from the logged counts key "recordsWritten". Null when the
  // job did not log a records-written count. Other counts are not records written and are not shown as such.
  recordsWritten: number | null;
}

// AB#ST-016, criterion 1: the records-written value of a logged count set (a non-negative whole number), or null.
function recordsWrittenOf(counts: Record<string, unknown> | null): number | null {
  const value = counts === null ? undefined : counts.recordsWritten;
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;
}

export interface NightlyJobStatus {
  code: string;
  name: string;
  scheduledAt: string;
  // undefined when the job has no run in UPV2_LOG_DATASYNC yet.
  lastRun: JobLastRun | undefined;
}

function parseCounts(raw: string | null): Record<string, unknown> | null {
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

// AB#ST-016, criterion 1 (FR-ADM-04): every job of the nightly chain with its latest run in UPV2_LOG_DATASYNC (start, end, success
// flag and counts). The latest run is the row with the highest ID for the job code.
// AB#PAM-10, criterion 3: the mailbox poll's runs are listed with the chain's jobs (the default list).
export function readLastJobRuns(
  dbPath: string,
  steps: readonly NightlyChainStep[] = [...NIGHTLY_CHAIN_STEPS, DAILY_NOTIFICATIONS_STEP, MAILBOX_POLL_JOB]
): NightlyJobStatus[] {
  const db = new DatabaseSync(dbPath);
  try {
    ensureDataSyncLogSchema(db);
    const rows = db
      .prepare(
        `SELECT l.JOB_CODE AS code, l.SUCCESS AS success, l.COUNTS AS counts, l.START_TIME AS startTime, l.END_TIME AS endTime
         FROM UPV2_LOG_DATASYNC l
         WHERE l.ID IN (SELECT MAX(x.ID) FROM UPV2_LOG_DATASYNC x GROUP BY x.JOB_CODE)`
      )
      .all() as unknown as {
      code: string;
      success: number;
      counts: string | null;
      startTime: string;
      endTime: string;
    }[];
    const latest = new Map<string, JobLastRun>();
    for (const r of rows) {
      const counts = parseCounts(r.counts === null ? null : String(r.counts));
      latest.set(String(r.code), {
        startedAt: String(r.startTime),
        endedAt: String(r.endTime),
        success: Number(r.success) === 1,
        counts,
        recordsWritten: recordsWrittenOf(counts),
      });
    }
    return steps.map((step) => ({
      code: step.code,
      name: step.name,
      scheduledAt: step.scheduledAt,
      lastRun: latest.get(step.code),
    }));
  } finally {
    db.close();
  }
}
