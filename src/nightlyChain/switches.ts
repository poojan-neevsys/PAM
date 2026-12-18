import { DatabaseSync } from 'node:sqlite';
import type { JobFailure } from '../jobFailureEmail';
import { isNightlyJobCode } from './run';
import { NIGHTLY_CHAIN_STEPS, NightlyChainStep } from './steps';

// AB#ST-015, criterion 2: one row per job run in UPV2_LOG_DATASYNC (success, counts, start, end).
export function ensureDataSyncLogSchema(db: DatabaseSync): void {
  db.exec(`
CREATE TABLE IF NOT EXISTS UPV2_LOG_DATASYNC (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  JOB_CODE TEXT NOT NULL,
  JOB_NAME TEXT NOT NULL,
  SCHEDULED_AT TEXT NOT NULL,
  SUCCESS INTEGER NOT NULL CHECK (SUCCESS IN (0, 1)),
  COUNTS TEXT NULL,
  START_TIME TEXT NOT NULL,
  END_TIME TEXT NOT NULL
);
`);
  // AB#PAM-10, criterion 3 (PF-04): the latest run of each job is found from this index, not by scanning the whole log.
  db.exec('CREATE INDEX IF NOT EXISTS UPV2_LOG_DATASYNC_JOB_ID ON UPV2_LOG_DATASYNC (JOB_CODE, ID)');
}

export interface NightlyChainResult {
  // Codes of the steps that finished successfully, in run order.
  completed: string[];
  // Code of the first step that failed, or null when every step that ran succeeded. Steps after a failure are skipped
  // unless they are independent (AB#ST-017, criterion 1).
  failedJob: string | null;
}

// AB#ST-015, criterion 2 / AB#PAM-10, criterion 3: writes one row of the data sync log (the Data load monitor's source).
export function writeLogRow(
  dbPath: string,
  step: NightlyChainStep,
  success: boolean,
  counts: object | null,
  start: Date,
  end: Date
): void {
  const db = new DatabaseSync(dbPath);
  try {
    ensureDataSyncLogSchema(db);
    db.prepare(
      `INSERT INTO UPV2_LOG_DATASYNC (JOB_CODE, JOB_NAME, SCHEDULED_AT, SUCCESS, COUNTS, START_TIME, END_TIME)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      step.code,
      step.name,
      step.scheduledAt,
      success ? 1 : 0,
      counts === null ? null : JSON.stringify(counts),
      start.toISOString(),
      end.toISOString()
    );
  } finally {
    db.close();
  }
}

export interface NightlyChainOptions {
  // AB#ST-015, criterion 1: waits until the given instant before a step runs. Omitted: the steps run back to back.
  waitUntil?: (dueAt: Date) => Promise<void>;
  // AB#ST-020, criterion 1: whether a job is switched on. Omitted: isJobSwitchedOn reads PAM_JOB_DISABLED.
  switchedOn?: (code: string) => boolean;
  // AB#ST-031, criterion 1 (N-10): sends the "Job failure" email for a failed scheduled job. Omitted: sendJobFailureEmail
  // sends it to JOB_ALERT_RECEIVERS.
  notifyFailure?: (failure: JobFailure) => Promise<unknown>;
}

// AB#ST-020, criterion 1 (FR-JOB-07): every job has an on/off switch. A job is on unless its code is listed in PAM_JOB_DISABLED
// (comma-separated job codes, for example "HISTORY,USAGE_CAPTURE"). A switched-off job does not run at its scheduled time and
// cannot be re-run. Assumption: the switch is an environment setting (this repository has no admin screen for it).
export function isJobSwitchedOn(code: string, env: Record<string, string | undefined> = process.env): boolean {
  const off = (env.PAM_JOB_DISABLED ?? '')
    .split(',')
    .map((c) => c.trim())
    .filter((c) => c !== '');
  return !off.includes(code);
}

// AB#ST-054, criterion 1 (TR-JOB-07): an administrator turns each job on or off from the Data load monitor. The choice is kept in
// UPV2_JOB_SWITCH (one row per job code that was switched). A job with a stored choice follows that choice, whatever PAM_JOB_DISABLED
// says, so every job can be turned on and off from the screen. A job with no stored choice follows the configuration (isJobSwitchedOn).
// Assumption: PAM_JOB_DISABLED is the default state of a job until an administrator changes it.
export function ensureJobSwitchSchema(db: DatabaseSync): void {
  db.exec(`
CREATE TABLE IF NOT EXISTS UPV2_JOB_SWITCH (
  JOB_CODE TEXT PRIMARY KEY,
  SWITCHED_ON INTEGER NOT NULL CHECK (SWITCHED_ON IN (0, 1)),
  UPDATED_BY TEXT NOT NULL,
  UPDATED_AT TEXT NOT NULL
);
`);
}

// The administrator's stored choices: job code -> on (true) or off (false).
function storedSwitches(dbPath: string): Map<string, boolean> {
  const db = new DatabaseSync(dbPath);
  try {
    ensureJobSwitchSchema(db);
    const rows = db.prepare('SELECT JOB_CODE AS code, SWITCHED_ON AS on_state FROM UPV2_JOB_SWITCH').all() as unknown as {
      code: string;
      on_state: number;
    }[];
    return new Map(rows.map((r) => [String(r.code), Number(r.on_state) === 1] as [string, boolean]));
  } finally {
    db.close();
  }
}

// AB#ST-054, criterion 1: whether a job is on: the administrator's stored choice when there is one, otherwise the configuration.
export function isJobOn(dbPath: string, code: string, env: Record<string, string | undefined> = process.env): boolean {
  const stored = storedSwitches(dbPath).get(code);
  return stored !== undefined ? stored : isJobSwitchedOn(code, env);
}

// AB#ST-054, criterion 1: the on/off state of every nightly job (true = on), for the Data load monitor.
export function nightlyJobStates(dbPath: string, env: Record<string, string | undefined> = process.env): Map<string, boolean> {
  const stored = storedSwitches(dbPath);
  return new Map(
    NIGHTLY_CHAIN_STEPS.map((step) => {
      const choice = stored.get(step.code);
      return [step.code, choice !== undefined ? choice : isJobSwitchedOn(step.code, env)] as [string, boolean];
    })
  );
}

// AB#ST-054, criterion 1: records an administrator's choice for one nightly job. Later runs and re-runs follow it at once.
export function setJobSwitch(dbPath: string, code: string, on: boolean, actor: string, at: Date): void {
  if (!isNightlyJobCode(code)) throw new Error('Unknown job.');
  const db = new DatabaseSync(dbPath);
  try {
    ensureJobSwitchSchema(db);
    db.prepare(
      `INSERT INTO UPV2_JOB_SWITCH (JOB_CODE, SWITCHED_ON, UPDATED_BY, UPDATED_AT) VALUES (?, ?, ?, ?)
       ON CONFLICT(JOB_CODE) DO UPDATE SET SWITCHED_ON = excluded.SWITCHED_ON, UPDATED_BY = excluded.UPDATED_BY, UPDATED_AT = excluded.UPDATED_AT`
    ).run(code, on ? 1 : 0, actor, at.toISOString());
  } finally {
    db.close();
  }
}
