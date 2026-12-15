import { DatabaseSync } from 'node:sqlite';

// AB#ST-014 (FR-ALR-03, BR-MET-06): the alert metrics snapshot, stored after the nightly alert refresh for the trend tiles
// and the 3- and 6-month charts. Called by refreshNightlyAlerts inside its transaction, so the counts match the stored alerts.
// Assumption: GMPA_METRIC and the MPA metric table are not specified in the repository; their layout below is chosen here.
// Assumption: one snapshot per Eastern calendar day. A second run on the same day replaces that day's rows.

export const MPA_METRIC_STATUS = 'STATUS';
export const MPA_METRIC_TOTAL_ACTIVE = 'TOTAL_ACTIVE';
export const MPA_METRIC_DECISIONS = 'DECISIONS';
// Assumption: "active" MPA requests are the Open and Needs Routing requests (the same statuses the notifications use).
const ACTIVE_STATUSES: readonly string[] = ['Open', 'Needs Routing'];

const ZONED_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// Eastern calendar date (YYYY-MM-DD) of an instant; the snapshot day is the Eastern day of the run.
export function zonedDate(instant: Date): string {
  return ZONED_DATE.format(instant);
}

// AB#ST-014, criteria 1-2: GMPA_METRIC holds the daily active-alert count per alert type; GMPA_MPA_METRIC holds the daily
// MPA figures (status breakdown, total active and decisions). STATUS is '' for the figures that are not a status.
export function ensureAlertMetricSchema(db: DatabaseSync): void {
  db.exec(`
CREATE TABLE IF NOT EXISTS GMPA_METRIC (
  METRIC_DATE TEXT NOT NULL,
  ALERT_TYPE_CODE TEXT NOT NULL,
  METRIC_COUNT INTEGER NOT NULL,
  PRIMARY KEY (METRIC_DATE, ALERT_TYPE_CODE)
);
CREATE TABLE IF NOT EXISTS GMPA_MPA_METRIC (
  METRIC_DATE TEXT NOT NULL,
  MPA_METRIC_CODE TEXT NOT NULL,
  STATUS TEXT NOT NULL,
  METRIC_COUNT INTEGER NOT NULL,
  PRIMARY KEY (METRIC_DATE, MPA_METRIC_CODE, STATUS)
);
`);
}

interface AlertTypeCountRow {
  code: string;
  total: number;
}

interface StatusCountRow {
  status: string;
  total: number;
}

interface DecisionRow {
  decisionAt: string;
}

// AB#ST-014, criteria 1-2: replaces the snapshot of the given Eastern day with the current counts. Runs inside the
// caller's transaction (after the alerts were refreshed and the MPA schema exists).
export function storeAlertMetricsSnapshot(db: DatabaseSync, metricDate: string): void {
  // Criterion 1: daily counts per alert metric. Every alert type gets a row, zero when no alert is active.
  db.prepare('DELETE FROM GMPA_METRIC WHERE METRIC_DATE = ?').run(metricDate);
  const alertCounts = db
    .prepare(
      `SELECT t.CODE AS code, COUNT(a.ID) AS total
       FROM GMPA_ALERT_TYPE t
       LEFT JOIN GMPA_ALERT a ON a.ALERT_TYPE_CODE = t.CODE
       GROUP BY t.CODE
       ORDER BY t.CODE`
    )
    .all() as unknown as AlertTypeCountRow[];
  const insertAlertCount = db.prepare(
    'INSERT INTO GMPA_METRIC (METRIC_DATE, ALERT_TYPE_CODE, METRIC_COUNT) VALUES (?, ?, ?)'
  );
  for (const row of alertCounts) insertAlertCount.run(metricDate, row.code, Number(row.total));

  // Criterion 2 (BR-MET-06): MPA status breakdown, total active and decisions.
  db.prepare('DELETE FROM GMPA_MPA_METRIC WHERE METRIC_DATE = ?').run(metricDate);
  const insertMpaMetric = db.prepare(
    'INSERT INTO GMPA_MPA_METRIC (METRIC_DATE, MPA_METRIC_CODE, STATUS, METRIC_COUNT) VALUES (?, ?, ?, ?)'
  );
  const statusCounts = db
    .prepare(
      `SELECT COALESCE(STATUS, '') AS status, COUNT(*) AS total
       FROM PAM_WF_PAYMENT_REQUEST
       GROUP BY COALESCE(STATUS, '')
       ORDER BY COALESCE(STATUS, '')`
    )
    .all() as unknown as StatusCountRow[];
  let totalActive = 0;
  for (const row of statusCounts) {
    const total = Number(row.total);
    insertMpaMetric.run(metricDate, MPA_METRIC_STATUS, row.status, total);
    if (ACTIVE_STATUSES.includes(row.status)) totalActive += total;
  }
  insertMpaMetric.run(metricDate, MPA_METRIC_TOTAL_ACTIVE, '', totalActive);

  // Decisions made on the snapshot day (Eastern), from the decision time stored with each decided request.
  const decisions = db
    .prepare(
      `SELECT DECISION_AT AS decisionAt FROM PAM_WF_PAYMENT_REQUEST
       WHERE DECISION_AT IS NOT NULL AND DECISION_AT <> ''`
    )
    .all() as unknown as DecisionRow[];
  let decided = 0;
  for (const row of decisions) {
    const at = Date.parse(row.decisionAt);
    if (!Number.isNaN(at) && zonedDate(new Date(at)) === metricDate) decided += 1;
  }
  insertMpaMetric.run(metricDate, MPA_METRIC_DECISIONS, '', decided);
}
