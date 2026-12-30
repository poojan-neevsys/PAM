import { DatabaseSync } from 'node:sqlite';
import { ensureAlertSchema, refreshNightlyAlerts } from '../nightlyAlertRefresh';
import { sendDailyMpaNotifications } from '../mpaDailyNotifications';
import { captureDailyUsage, refreshUserLicenses } from '../usageCapture';
import { SHOWN_ALERT } from '../alertCatalogue';
import type * as AlertMetricsSnapshot from '../alertMetricsSnapshot';
import { scheduledJobMailer } from '../opsMonitoring';
import { loadUpstreamTableRows } from '../upstreamGrantSource';
import { ensureConfigItemSchema } from '../configTables';
import { isInactivityEmailsEnabled } from '../featureFlags';
import { deactivateInactiveAccounts, sendInactivityWarnings } from '../inactivityWarning';
import { IDENTIFIER, replaceTableFromStaging } from './upstreamLoad';
import { ensureMpaIntakeSchema } from '../mpaIntake';
import { setReturnOfFundsTrackingStatus } from '../mpaDecision/returnOfFunds';
import { RETURN_OF_FUNDS_REOPEN_OPTION } from '../paymentRequestAlerts';
import {
  RETURN_OF_FUNDS_CLOSED,
  RETURN_OF_FUNDS_REQUESTED,
  nextReturnOfFundsTrackingStatus,
} from '../returnOfFundsTracking';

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
  return require('../alertMetricsSnapshot');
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
      const row = db.prepare(`SELECT COUNT(*) AS n FROM GMPA_ALERT a WHERE ${SHOWN_ALERT}`).get() as unknown as { n: number };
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

// AB#R-65, criteria 2-4: the daily Return of Funds tracking, after the alert refresh. For each request not yet Closed (and each
// older reopen request with no tracking status, which counts as Return Of Funds Requested), it reads the PMS status and the
// current PMS amounts of its document number and moves the status at most one step (returnOfFundsTracking.ts). Each change
// writes one history event with the user "System". No PMS data for the document number: nothing changes (criterion 4).
// Assumption: the PMS status is the first non-empty pms_status of the document's FCO lines (grant_pms_fco_line).
function returnOfFundsTrackingJob(dbPath: string, now: Date = new Date()): object {
  const nowIso = now.toISOString();
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    const hasLines = db
      .prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'grant_pms_fco_line'")
      .get();
    const requests = db
      .prepare(
        `SELECT r.ID AS id, TRIM(COALESCE(r.ROUTED_DOCUMENT_NUMBER, '')) AS documentNumber,
                r.RETURN_OF_FUNDS_TRACKING_STATUS AS trackingStatus,
                r.PMS_AUTHORIZED_AMOUNT AS savedAuthorized, r.PMS_CHARGED_AMOUNT AS savedCharged,
                r.PMS_DISBURSED_AMOUNT AS savedDisbursed, r.PMS_EXPIRED_AMOUNT AS savedExpired
         FROM PAM_WF_PAYMENT_REQUEST r
         WHERE COALESCE(r.RETURN_OF_FUNDS_TRACKING_STATUS, '') <> ?
           AND (r.RETURN_OF_FUNDS_TRACKING_STATUS IS NOT NULL
                OR EXISTS (SELECT 1 FROM PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY h
                           WHERE h.REQUEST_ID = r.ID AND h.FIELD = 'Response to Request' AND h.NEW_VALUE = ?))
         ORDER BY r.ID`
      )
      .all(RETURN_OF_FUNDS_CLOSED, RETURN_OF_FUNDS_REOPEN_OPTION) as unknown as {
      id: number;
      documentNumber: string;
      trackingStatus: string | null;
      savedAuthorized: string | null;
      savedCharged: string | null;
      savedDisbursed: string | null;
      savedExpired: string | null;
    }[];
    let changed = 0;
    db.exec('BEGIN');
    try {
      for (const r of requests) {
        if (r.documentNumber === '' || !hasLines) continue;
        const pms = db
          .prepare(
            "SELECT TRIM(pms_status) AS pmsStatus FROM grant_pms_fco_line WHERE document_number = ? AND TRIM(COALESCE(pms_status, '')) <> '' ORDER BY id LIMIT 1"
          )
          .get(r.documentNumber) as unknown as { pmsStatus: string } | undefined;
        if (!pms) continue;
        const totals = db
          .prepare(
            `SELECT COALESCE(CAST(SUM(authorized) AS TEXT), '') AS authorized, COALESCE(CAST(SUM(charged) AS TEXT), '') AS charged,
                    COALESCE(CAST(SUM(disbursed) AS TEXT), '') AS disbursed, COALESCE(CAST(SUM(expired) AS TEXT), '') AS expired
             FROM grant_pms_fco_line WHERE document_number = ?`
          )
          .get(r.documentNumber) as unknown as { authorized: string; charged: string; disbursed: string; expired: string };
        const current = {
          authorized: totals.authorized,
          charged: totals.charged,
          disbursed: totals.disbursed,
          expired: totals.expired,
        };
        const saved = {
          authorized: r.savedAuthorized,
          charged: r.savedCharged,
          disbursed: r.savedDisbursed,
          expired: r.savedExpired,
        };
        // The status this run works from: an older reopen request with no stored status is Return Of Funds Requested.
        const effective = (r.trackingStatus ?? '').trim() === '' ? RETURN_OF_FUNDS_REQUESTED : (r.trackingStatus ?? '').trim();
        const next = nextReturnOfFundsTrackingStatus(effective, pms.pmsStatus, saved, current);
        if (next !== effective) {
          setReturnOfFundsTrackingStatus(db, r.id, effective, next, 'Return of Funds Tracking', 'System', nowIso);
          changed += 1;
        }
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    return { checked: requests.length, changed };
  } finally {
    db.close();
  }
}

// AB#PAM-14, criterion 7 (D-014, TR-JOB-01 row 7): the alert and event history write, after the alert refresh. The refresh stores
// each raised or cleared alert in GMPA_ALERT_EVENT; this step makes sure that history exists and logs its counts (the events
// recorded and the alerts active after the refresh).
function alertAndEventHistoryWrite(dbPath: string): object {
  const db = new DatabaseSync(dbPath);
  try {
    ensureAlertSchema(db);
    const events = db.prepare('SELECT COUNT(*) AS n FROM GMPA_ALERT_EVENT').get() as unknown as { n: number };
    const active = db.prepare(`SELECT COUNT(*) AS n FROM GMPA_ALERT a WHERE ${SHOWN_ALERT}`).get() as unknown as { n: number };
    return { alertEvents: Number(events.n), activeAlerts: Number(active.n) };
  } finally {
    db.close();
  }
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
  // AB#PAM-14, criterion 7 (D-014): the history data load is part of the data loads, so it runs before the alert refresh.
  { code: 'HISTORY', name: 'History', scheduledAt: '01:30', run: upstreamFullRefresh('HISTORY') },
  // AB#ST-049, criterion 1 (TR-JOB-02) and AB#PAM-14, criterion 3 (D-014, TR-JOB-01 rows 6-7): the alert refresh runs after the data
  // loads, at 2:00 AM, and is skipped when a load failed (it is not independent).
  {
    code: 'ALERT_REFRESH',
    name: 'Alert refresh',
    scheduledAt: '02:00',
    run: (dbPath) => refreshNightlyAlerts(dbPath),
  },
  // AB#R-65, criteria 2-4: the Return of Funds tracking runs once a day after the alert refresh, for requests not yet Closed.
  { code: 'RETURN_OF_FUNDS_TRACKING', name: 'Return of Funds tracking', scheduledAt: '02:30', run: (dbPath) => returnOfFundsTrackingJob(dbPath) },
  // AB#PAM-14, criterion 7 (D-014, TR-JOB-01 row 7): the alert and event history is written at 3:00 AM, after the alert refresh.
  { code: 'ALERT_HISTORY', name: 'Alert and event history', scheduledAt: '03:00', run: alertAndEventHistoryWrite },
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
];

// AB#PAM-14, criterion 6 (FR-JOB-04, TR-JOB-05): the daily notifications are a separate process at 8:00 AM ET (see
// mpaDailyNotificationsCli.ts), not a step of the nightly chain, so a failed load or alert step does not stop them.
export const DAILY_NOTIFICATIONS_STEP: NightlyChainStep = {
  code: 'MPA_NOTIFICATIONS',
  name: 'MPA notifications',
  scheduledAt: '08:00',
  // AB#ST-031, criterion 2: the scheduled email goes through the alerting mailer (email failure alert).
  run: (dbPath) => sendDailyMpaNotifications(dbPath, process.env, scheduledJobMailer),
};
