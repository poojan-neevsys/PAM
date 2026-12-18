import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { ensureAlertSchema, refreshNightlyAlerts } from './nightlyAlertRefresh';
import { sendDailyMpaNotifications } from './mpaDailyNotifications';
import { captureDailyUsage, refreshUserLicenses } from './usageCapture';
import { sendJobFailureEmail } from './jobFailureEmail';
import type * as AlertMetricsSnapshot from './alertMetricsSnapshot';
import type { JobFailure } from './jobFailureEmail';
import { logEvent, scheduledJobMailer } from './opsMonitoring';
import { loadUpstreamTableRows } from './upstreamGrantSource';
import { ensureConfigItemSchema } from './configTables';
import { isInactivityEmailsEnabled } from './featureFlags';
import { deactivateInactiveAccounts, sendInactivityWarnings } from './inactivityWarning';

// AB#ST-015 (FR-ALR-01, PF-09): the nightly load and alert refresh chain, run as `npm run nightly-chain`.
// Assumption: the steps run in the order of NIGHTLY_CHAIN_STEPS, one pass per run. The times are Eastern time.
// AB#ST-015, criterion 1: when runNightlyChain is given a waitUntil option (the CLI does this), each step waits for its
// scheduled time before it runs, so a step never runs earlier than its slot in the nightly schedule.
// Assumption: a failed step stops the chain, because each later step depends on the data of the earlier ones.
// AB#ST-017, criterion 1: the usage capture and alert metrics steps are marked independent, so they still run at their
// scheduled times when an earlier load step failed (they do not depend on those loads).
// AB#ST-047, criterion 1 (TR-DAT-09, TR-JOB-01): in a production build the load jobs load their tables from Upstream (see
// UPSTREAM_FULL_REFRESH_FEEDS). A load job with no registered feed fails before it touches any table. The failure is logged,
// the chain stops, and the prior data is kept.
// AB#ST-021, criterion 1: a load job whose feed is registered (UPSTREAM_FULL_REFRESH_FEEDS) loads its rows through the
// staged full refresh (replaceTableFromStaging): a failed load keeps the last good data, and the job is then logged as failed.
// AB#ST-021, criterion 2: a full refresh replaces the table content in one transaction, so a re-run never duplicates rows.

export interface NightlyChainStep {
  code: string;
  name: string;
  // Scheduled start, "HH:MM" Eastern time.
  scheduledAt: string;
  // The job itself. Every step of the chain has one.
  run?: (dbPath: string) => Promise<object> | object;
  // AB#ST-017, criterion 1: when true, the step still runs after an earlier step failed, because it does not depend on that
  // step's data. Other (dependent) steps are skipped once a dependent step has failed (AB#PAM-10, criterion 1).
  independent?: boolean;
}

const UPSTREAM_FULL_REFRESH_NOT_CONFIGURED = 'Upstream full refresh is not configured.';

type FullRefreshRow = ReadonlyArray<string | number | null>;

// AB#ST-015, criterion 3: a full-refresh feed for one load job. loadRows returns the complete current set of rows from
// Upstream, in the order of columns; validateRows rejects an invalid set before any live row is replaced. When columns is
// omitted, the columns are the live table's columns (read from the database).
export interface FullRefreshFeed {
  table: string;
  columns?: readonly string[];
  loadRows: (
    dbPath: string,
    columns: readonly string[]
  ) => Promise<ReadonlyArray<FullRefreshRow>> | ReadonlyArray<FullRefreshRow>;
  validateRows: (rows: ReadonlyArray<FullRefreshRow>) => void;
}

// AB#ST-047, criterion 1 (TR-DAT-09, TR-JOB-01): the production Upstream feed of a load job. The rows are read from Upstream
// (loadUpstreamTableRows). Assumption: a load whose answer has no rows is rejected, so an empty answer never wipes a table.
function upstreamTableFeed(code: string, table: string): FullRefreshFeed {
  return {
    table,
    loadRows: (_dbPath, columns) => loadUpstreamTableRows(code, columns),
    validateRows: (rows) => {
      if (rows.length === 0) throw new Error('Upstream table response has no rows.');
    },
  };
}

// AB#ST-047, criterion 1 (TR-DAT-09, TR-JOB-01): the table each nightly load job replaces from Upstream. Assumption: the table
// names are not given in this repository; they are the tables of the PAM schema for each job, to be confirmed against the
// production schema. Only the table names are fixed in code (checked by replaceTableFromStaging before use in SQL).
// AB#FIX-02, criterion 3 (TR-JOB-01): REFERENCE_DATA loads the reference lists, which are the rows of pam_config_item (configTables.ts).
const UPSTREAM_LOAD_TABLES: Record<string, string> = {
  REFERENCE_DATA: 'pam_config_item',
  GRANTS_AND_LINKS: 'GRANT_RECORD',
  PMS_DOCUMENTS_AND_LINES: 'PMS_DOCUMENT_LINE',
  ASSIGNMENTS: 'GRANT_ASSIGNMENT',
  CONTACTS: 'CONTACT',
  APPLICATIONS: 'APPLICATION',
  RECIPIENTS: 'RECIPIENT',
  REGISTRATION: 'REGISTRATION',
  HISTORY: 'GRANT_HISTORY',
};

// AB#ST-015, criterion 3 / AB#ST-021, criterion 1 / AB#ST-047, criterion 1: the registered feeds by job code. Every nightly load
// job has its production Upstream feed here (TR-JOB-01).
export const UPSTREAM_FULL_REFRESH_FEEDS: Partial<Record<string, FullRefreshFeed>> = Object.fromEntries(
  Object.entries(UPSTREAM_LOAD_TABLES).map(([code, table]) => [code, upstreamTableFeed(code, table)])
);

// AB#ST-047, criterion 1: the columns of a live table, read from the database so a load keeps the table's own layout.
function liveTableColumns(dbPath: string, table: string): string[] {
  if (!IDENTIFIER.test(table)) throw new Error('Invalid table or column name.');
  const db = new DatabaseSync(dbPath);
  try {
    const rows = db.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[];
    if (rows.length === 0) throw new Error('Target table is not available.');
    return rows.map((r) => String(r.name));
  } finally {
    db.close();
  }
}

// AB#ST-015, criterion 3; AB#ST-021, criteria 1-2; AB#ST-047, criterion 1: a full-refresh load job. It loads the rows into staging,
// validates them and replaces the table content in one transaction (replaceTableFromStaging). With no feed registered for the
// job code, it fails with this error before any table is written, so the prior data is kept.
function upstreamFullRefresh(code: string): (dbPath: string) => Promise<object> {
  return async (dbPath) => {
    const feed = UPSTREAM_FULL_REFRESH_FEEDS[code];
    if (!feed) throw new Error(UPSTREAM_FULL_REFRESH_NOT_CONFIGURED);
    const columns = feed.columns ?? liveTableColumns(dbPath, feed.table);
    const rows = await feed.loadRows(dbPath, columns);
    const db = new DatabaseSync(dbPath);
    try {
      const recordsWritten = replaceTableFromStaging(db, feed.table, columns, rows, feed.validateRows);
      return { recordsWritten };
    } finally {
      db.close();
    }
  };
}

// AB#ST-017, criterion 1 (FR-JOB-03): usage capture starts at 5:30 AM ET and must finish within the 5:30-6:00 AM ET window.
// AB#ST-050, criterion 2 (TR-JOB-03): whenever the scheduled job runs, it captures the logins, site and record usage and user
// management events into NEXUS_USER_LOGIN, NEXUS_USER_ACTIVITY and NEXUS_USER_MANAGEMENT (and refreshes NEXUS_USER_LICENSE).
// Assumption: the scheduled run is switched on or off by PAM_JOB_DISABLED (AB#ST-020), not by PAM_FEATURE_USAGECAPTURE, so a
// run that happens is never reported as successful without capturing. The run's counts are returned for the log.
function usageCaptureJob(dbPath: string): object {
  return { captured: true, ...captureDailyUsage(dbPath) };
}

// Loading rule: the alert metrics module is required on first use (the same rule as nightlyAlertRefresh.ts).
function alertMetricsSnapshotModule(): typeof AlertMetricsSnapshot {
  return require('./alertMetricsSnapshot');
}

// AB#ST-050, criterion 1 (TR-JOB-03): alert metrics run at 6:15 AM ET. The job stores the daily counts per alert metric
// (GMPA_METRIC, with the MPA figures) for the Eastern day of the run, replacing that day's snapshot (one snapshot per
// Eastern day, as in alertMetricsSnapshot.ts). It also records the active alert count in the log. One transaction, so a
// failed run stores nothing.
function usageAndAlertMetrics(dbPath: string, now: Date = new Date()): object {
  const db = new DatabaseSync(dbPath);
  try {
    ensureAlertSchema(db);
    const metrics = alertMetricsSnapshotModule();
    metrics.ensureAlertMetricSchema(db);
    db.exec('BEGIN');
    try {
      metrics.storeAlertMetricsSnapshot(db, metrics.zonedDate(now), now);
      const row = db.prepare('SELECT COUNT(*) AS n FROM GMPA_ALERT').get() as unknown as { n: number };
      db.exec('COMMIT');
      return { activeAlerts: Number(row.n), metricsDate: metrics.zonedDate(now) };
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  } finally {
    db.close();
  }
}

// AB#ST-050, criterion 3 (TR-JOB-03): NEXUS_USER_LICENSE is refreshed at midnight ET.
function userLicenseRefreshJob(dbPath: string): object {
  return { licenseGroups: refreshUserLicenses(dbPath) };
}

// AB#PAM-10, criterion 1 (FR-JOB-01): the inactivity checks run in the chain at their Eastern times (05:00 deactivation, 05:15 warning,
// the same work as inactivityWarningCli.ts). Each keeps its own switch: PAM_FEATURE_INACTIVITYEMAILS is read here, and the job's on or
// off state is read by the chain (PAM_JOB_DISABLED or the Data load monitor). Off: nothing is sent or deactivated.
async function inactivityDeactivationJob(dbPath: string): Promise<object> {
  if (!isInactivityEmailsEnabled(process.env)) return { accountsDeactivated: 0 };
  return { accountsDeactivated: await deactivateInactiveAccounts(dbPath) };
}

async function inactivityWarningJob(dbPath: string): Promise<object> {
  if (!isInactivityEmailsEnabled(process.env)) return { warningsSent: 0 };
  return { warningsSent: await sendInactivityWarnings(dbPath) };
}

// AB#FIX-02, criterion 3 (TR-JOB-01): the reference data load. The reference table is created with its defaults when it is
// missing, then loaded through the staged full refresh.
async function referenceDataRefresh(dbPath: string): Promise<object> {
  ensureConfigItemSchema(dbPath);
  return upstreamFullRefresh('REFERENCE_DATA')(dbPath);
}

// AB#PAM-10, criteria 2-3 (FR-JOB-06): the MPA mailbox poll. It is not a step of the nightly chain, but its runs are logged in the
// same data sync log (UPV2_LOG_DATASYNC), so the Data load monitor lists it with the chain's jobs. Its scheduledAt is 'Interval'.
export const MAILBOX_POLL_JOB: NightlyChainStep = { code: 'MPA_MAILBOX_POLL', name: 'MPA mailbox poll', scheduledAt: 'Interval' };

// AB#ST-015, criterion 1: the chain in the order of PF-09.
export const NIGHTLY_CHAIN_STEPS: readonly NightlyChainStep[] = [
  { code: 'REFERENCE_DATA', name: 'Reference data', scheduledAt: '23:00', run: referenceDataRefresh },
  // AB#ST-050, criterion 3 (TR-JOB-03): the license refresh at midnight. It reads the user accounts only, so it is independent.
  { code: 'USER_LICENSE', name: 'User license', scheduledAt: '00:00', run: userLicenseRefreshJob, independent: true },
  { code: 'GRANTS_AND_LINKS', name: 'Grants and links', scheduledAt: '00:00', run: upstreamFullRefresh('GRANTS_AND_LINKS') },
  {
    code: 'PMS_DOCUMENTS_AND_LINES',
    name: 'PMS documents and lines',
    scheduledAt: '00:30',
    run: upstreamFullRefresh('PMS_DOCUMENTS_AND_LINES'),
  },
  { code: 'ASSIGNMENTS', name: 'Assignments', scheduledAt: '00:45', run: upstreamFullRefresh('ASSIGNMENTS') },
  { code: 'CONTACTS', name: 'Contacts', scheduledAt: '00:45', run: upstreamFullRefresh('CONTACTS') },
  { code: 'APPLICATIONS', name: 'Applications', scheduledAt: '01:00', run: upstreamFullRefresh('APPLICATIONS') },
  { code: 'RECIPIENTS', name: 'Recipients', scheduledAt: '01:00', run: upstreamFullRefresh('RECIPIENTS') },
  { code: 'REGISTRATION', name: 'Registration', scheduledAt: '01:00', run: upstreamFullRefresh('REGISTRATION') },
  { code: 'HISTORY', name: 'History', scheduledAt: '03:00', run: upstreamFullRefresh('HISTORY') },
  // AB#ST-049, criterion 1 (TR-JOB-02): the alert refresh runs after the sync, so it follows the last load step (HISTORY) and
  // is skipped when that load failed (it is not independent). Its slot is 03:00 so the scheduled instant never falls before
  // HISTORY's slot. Open decision D-014 (nominal 2 AM versus the load running until about 3 AM) is not decided here: the
  // refresh starts as soon as the load before it has finished.
  {
    code: 'ALERT_REFRESH',
    name: 'Alert refresh',
    scheduledAt: '03:00',
    run: (dbPath) => refreshNightlyAlerts(dbPath),
  },
  // AB#PAM-10, criterion 1 (FR-JOB-01) and AB#ST-051 (TR-JOB-04): the inactivity checks at 5:00 and 5:15 AM ET. Independent: they read
  // user sign-in data only, and a failure does not stop the usage capture or the 8:00 AM notifications.
  { code: 'INACTIVITY_DEACTIVATION', name: 'Inactivity deactivation (45 days)', scheduledAt: '05:00', run: inactivityDeactivationJob, independent: true },
  { code: 'INACTIVITY_WARNING', name: 'Inactivity warning (30 days)', scheduledAt: '05:15', run: inactivityWarningJob, independent: true },
  // AB#ST-017, criterion 1 (FR-JOB-03): usage capture 5:30-6:00 AM ET, then alert metrics at 6:15 AM ET.
  { code: 'USAGE_CAPTURE', name: 'Usage capture', scheduledAt: '05:30', run: usageCaptureJob, independent: true },
  // The job code is kept from the earlier single step so the logged history still matches.
  {
    code: 'USAGE_AND_ALERT_METRICS',
    name: 'Alert metrics',
    scheduledAt: '06:15',
    run: usageAndAlertMetrics,
    independent: true,
  },
  {
    code: 'MPA_NOTIFICATIONS',
    name: 'MPA notifications',
    scheduledAt: '08:00',
    // AB#ST-031, criterion 2: the scheduled email goes through the alerting mailer (email failure alert).
    run: (dbPath) => sendDailyMpaNotifications(dbPath, process.env, scheduledJobMailer),
  },
];

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const EASTERN_TIME_ZONE = 'America/New_York';
const easternParts = new Intl.DateTimeFormat('en-US', {
  timeZone: EASTERN_TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});

// Eastern wall-clock time of an instant, expressed as milliseconds of the same wall-clock values read as UTC.
function easternWallClock(instant: Date): number {
  const parts: Record<string, number> = {};
  for (const part of easternParts.formatToParts(instant)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute, parts.second);
}

// The instant whose Eastern wall-clock time is the given wall-clock value (daylight saving time handled by two passes).
function easternWallToInstant(wall: number): Date {
  const offsetAt = (t: number) => easternWallClock(new Date(t)) - t;
  const first = wall - offsetAt(wall);
  return new Date(wall - offsetAt(first));
}

// AB#ST-015, criterion 1: the instant each step is due. The chain belongs to the Eastern night closest to its start
// (a start at 11 PM, or a manual start later that night, anchors on the same night). A step whose time is earlier than the
// previous step's time falls on the next day (for example 00:00 after 23:00). The night starts at noon of the anchor day, so a
// first step before noon (for example 05:00) is on the morning after it. A step already due runs at once.
export function scheduledInstants(steps: readonly NightlyChainStep[], chainStart: Date): Date[] {
  const anchorDay = Math.floor((easternWallClock(chainStart) - 12 * HOUR_MS) / DAY_MS) * DAY_MS;
  let dayOffset = 0;
  let previousMinutes = 12 * 60;
  return steps.map((step) => {
    const [hours, minutes] = step.scheduledAt.split(':').map(Number);
    const dayMinutes = hours * 60 + minutes;
    if (dayMinutes < previousMinutes) dayOffset += 1;
    previousMinutes = dayMinutes;
    return easternWallToInstant(anchorDay + dayOffset * DAY_MS + dayMinutes * MINUTE_MS);
  });
}

// AB#ST-051, criterion 1 (TR-JOB-04): the instant of an "HH:MM" Eastern wall-clock time on the Eastern calendar day of `now`,
// or `dayOffset` Eastern calendar days later (AB#PAM-10, criterion 1: the calendar day is counted directly, not in elapsed hours).
export function easternInstantOnDay(now: Date, scheduledAt: string, dayOffset = 0): Date {
  const [hours, minutes] = scheduledAt.split(':').map(Number);
  const dayStart = Math.floor(easternWallClock(now) / DAY_MS) * DAY_MS + dayOffset * DAY_MS;
  return easternWallToInstant(dayStart + hours * HOUR_MS + minutes * MINUTE_MS);
}

// Waits until the given instant. Returns at once when the instant has passed.
export function sleepUntil(dueAt: Date): Promise<void> {
  const delay = dueAt.getTime() - Date.now();
  if (delay <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, delay));
}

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

// AB#ST-020, criterion 4 (FR-JOB-07): a job never overlaps itself, also across processes and application instances. Each run
// holds a row in UPV2_JOB_LOCK (one row per job code) while it runs. The row is taken with one atomic upsert that only succeeds
// when no unexpired lock exists, so a second run waits (polls) until the first run releases the row. A lock left by a crashed
// run expires after JOB_LOCK_LEASE_MS and is then taken over. Assumption: the lease is longer than any job run.
// Runs of the same job code in this process are also queued in order (runQueues); different jobs do not wait for each other.
const JOB_LOCK_LEASE_MS = 6 * HOUR_MS;
const JOB_LOCK_POLL_MS = 1_000;
const runQueues = new Map<string, Promise<void>>();

// AB#ST-020, criterion 4: the lock table, created on first use.
export function ensureJobLockSchema(db: DatabaseSync): void {
  db.exec(`
CREATE TABLE IF NOT EXISTS UPV2_JOB_LOCK (
  JOB_CODE TEXT PRIMARY KEY,
  OWNER TEXT NOT NULL,
  EXPIRES_AT INTEGER NOT NULL
);
`);
}

// Takes the lock for the job code when it is free or expired. Returns true when this owner now holds it.
function tryAcquireJobLock(
  dbPath: string,
  code: string,
  owner: string,
  nowMs: number,
  leaseMs: number = JOB_LOCK_LEASE_MS
): boolean {
  const db = new DatabaseSync(dbPath);
  try {
    ensureJobLockSchema(db);
    const result = db
      .prepare(
        `INSERT INTO UPV2_JOB_LOCK (JOB_CODE, OWNER, EXPIRES_AT) VALUES (?, ?, ?)
         ON CONFLICT(JOB_CODE) DO UPDATE SET OWNER = excluded.OWNER, EXPIRES_AT = excluded.EXPIRES_AT
         WHERE UPV2_JOB_LOCK.EXPIRES_AT <= ?`
      )
      .run(code, owner, nowMs + leaseMs, nowMs);
    return Number(result.changes) === 1;
  } finally {
    db.close();
  }
}

// A database that is busy with another run's write is not an error here: the caller tries again.
function isBusyError(e: unknown): boolean {
  return e instanceof Error && /locked|busy/i.test(e.message);
}

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Waits until this run holds the job lock; returns the owner token that releases it.
async function acquireJobLock(dbPath: string, code: string): Promise<string> {
  const owner = randomUUID();
  for (;;) {
    let acquired = false;
    try {
      acquired = tryAcquireJobLock(dbPath, code, owner, Date.now());
    } catch (e) {
      if (!isBusyError(e)) throw e;
    }
    if (acquired) return owner;
    await pause(JOB_LOCK_POLL_MS);
  }
}

function releaseJobLock(dbPath: string, code: string, owner: string): void {
  const db = new DatabaseSync(dbPath);
  try {
    ensureJobLockSchema(db);
    db.prepare('DELETE FROM UPV2_JOB_LOCK WHERE JOB_CODE = ? AND OWNER = ?').run(code, owner);
  } finally {
    db.close();
  }
}

// AB#PAM-10, criterion 3: runs the task only when the job lock is free right now, across processes. The lock is taken with the same
// atomic upsert as the chain's runs, and released after the task. Returns false, without running the task, when another run holds it
// (the caller logs the skip). A lock left by a crashed run expires after leaseMs.
export async function runIfJobFree(
  dbPath: string,
  code: string,
  leaseMs: number,
  task: () => Promise<void>
): Promise<boolean> {
  const owner = randomUUID();
  let acquired = false;
  try {
    acquired = tryAcquireJobLock(dbPath, code, owner, Date.now(), leaseMs);
  } catch (e) {
    if (!isBusyError(e)) throw e;
  }
  if (!acquired) return false;
  try {
    await task();
  } finally {
    releaseJobLock(dbPath, code, owner);
  }
  return true;
}

// Runs the task while holding the job lock. The task runs only after the lock is taken, so it sees the job's current switch state.
function runExclusive<T>(dbPath: string, code: string, task: () => Promise<T>): Promise<T> {
  const previous = runQueues.get(code) ?? Promise.resolve();
  const run = previous.then(async () => {
    const owner = await acquireJobLock(dbPath, code);
    try {
      return await task();
    } finally {
      releaseJobLock(dbPath, code, owner);
    }
  });
  const settled = run.then(
    () => undefined,
    () => undefined
  );
  runQueues.set(code, settled);
  void settled.then(() => {
    if (runQueues.get(code) === settled) runQueues.delete(code);
  });
  return run;
}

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
export function isNightlyJobCode(code: string): boolean {
  return NIGHTLY_CHAIN_STEPS.some((step) => step.code === code);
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
  const step = NIGHTLY_CHAIN_STEPS.find((s) => s.code === code);
  if (!step) throw new Error('Unknown job.');
  // AB#ST-054, criterion 1: a job switched off (in the configuration or by an administrator) cannot be re-run. The switch is read
  // again once the job lock is held, so a switch-off that lands while a re-run waits stops this re-run.
  if (!isJobOn(dbPath, code)) throw new Error(JOB_SWITCHED_OFF);
  const outcome = await runExclusive(dbPath, code, async () => {
    if (!isJobOn(dbPath, code)) throw new Error(JOB_SWITCHED_OFF);
    return runStepAndLog(dbPath, step, clock);
  });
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
  steps: readonly NightlyChainStep[] = [...NIGHTLY_CHAIN_STEPS, MAILBOX_POLL_JOB]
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

// Letters, digits and underscores only, so a name is always safe to place in SQL. Both the PAM upper-case table names and
// lower-case test tables are accepted.
const IDENTIFIER = /^[A-Za-z][A-Za-z0-9_]*$/;
// AB#ST-048, criterion 3: the column that marks a row edited in PAM. Such a row survives the nightly full refresh.
const MANUAL_FLAG_COLUMN = 'IS_MANUALLY_DEFINED';

// AB#ST-015, criterion 3: loads rows into a staging copy of the table, validates them, and only then replaces the table
// content in one transaction. A failed load or validation leaves the prior data in the table and drops the staging copy.
// Table and column names are fixed in code, never taken from input; they are checked anyway before use in SQL.
export function replaceTableFromStaging(
  db: DatabaseSync,
  table: string,
  columns: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number | null>>,
  validateRows: (rows: ReadonlyArray<ReadonlyArray<string | number | null>>) => void
): number {
  if (!IDENTIFIER.test(table) || columns.length === 0 || !columns.every((c) => IDENTIFIER.test(c))) {
    throw new Error('Invalid table or column name.');
  }
  const staging = `${table}_STAGING`;
  const columnList = columns.join(', ');
  const placeholders = columns.map(() => '?').join(', ');
  db.exec(`DROP TABLE IF EXISTS ${staging}`);
  db.exec(`CREATE TABLE ${staging} AS SELECT ${columnList} FROM ${table} WHERE 0`);
  try {
    // Validation runs before any row is written, so an invalid load never reaches the live table.
    validateRows(rows);
    const insertStaging = db.prepare(`INSERT INTO ${staging} (${columnList}) VALUES (${placeholders})`);
    db.exec('BEGIN');
    try {
      for (const row of rows) insertStaging.run(...row);
      const staged = db.prepare(`SELECT COUNT(*) AS n FROM ${staging}`).get() as unknown as { n: number };
      if (staged.n !== rows.length) throw new Error('Staged row count does not match the load.');
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    // AB#ST-048, criterion 3 (TR-JOB-01): rows edited in PAM (IS_MANUALLY_DEFINED = 1) are not replaced by the nightly refresh.
    // Assumption: the flag, when the live table has it, marks rows that Upstream does not own; they are kept as they are.
    const hasManualFlag = (
      db.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[]
    ).some((c) => String(c.name) === MANUAL_FLAG_COLUMN);
    const keepManualRows = hasManualFlag ? ` WHERE ${MANUAL_FLAG_COLUMN} IS NOT 1` : '';
    db.exec('BEGIN');
    try {
      db.exec(`DELETE FROM ${table}${keepManualRows}`);
      db.exec(`INSERT INTO ${table} (${columnList}) SELECT ${columnList} FROM ${staging}`);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    return rows.length;
  } finally {
    db.exec(`DROP TABLE IF EXISTS ${staging}`);
  }
}
