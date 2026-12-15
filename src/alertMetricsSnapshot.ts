import { DatabaseSync } from 'node:sqlite';
import type * as PaymentRequestAlerts from './paymentRequestAlerts';
import type * as PaymentRequestAlertsReport from './paymentRequestAlertsReport';

// AB#ST-014 (FR-ALR-03, BR-MET-06): the alert metrics snapshot, stored after the nightly alert refresh for the trend tiles
// and the 3- and 6-month charts. Called by refreshNightlyAlerts inside its transaction, so the counts match the stored alerts.
// Assumption: GMPA_METRIC and the MPA metric table are not specified in the repository; their layout below is chosen here.
// Assumption: one snapshot per Eastern calendar day. A second run on the same day replaces that day's rows.
// Loading rule: the unit tests load this file as an ES module, so the payment request modules are required on first use
// (the same rule as nightlyAlertRefresh.ts). Their type imports are erased at build time.

function paymentRequestAlertsModule(): typeof PaymentRequestAlerts {
  return require('./paymentRequestAlerts');
}
function paymentRequestAlertsReportModule(): typeof PaymentRequestAlertsReport {
  return require('./paymentRequestAlertsReport');
}

export const MPA_METRIC_STATUS = 'STATUS';
export const MPA_METRIC_TOTAL_ACTIVE = 'TOTAL_ACTIVE';
export const MPA_METRIC_DECISIONS = 'DECISIONS';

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
// AB#ST-038, criterion 1: GMPA_METRIC_CAPTURE holds the timestamp of the daily capture (one row per Eastern day).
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
CREATE TABLE IF NOT EXISTS GMPA_METRIC_CAPTURE (
  METRIC_DATE TEXT PRIMARY KEY,
  CAPTURED_AT TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS GMPA_MPA_DECISION (
  METRIC_DATE TEXT NOT NULL,
  REQUEST_ID INTEGER NOT NULL,
  REQUEST_REF TEXT NOT NULL,
  DECISION TEXT NOT NULL,
  DECISION_BY TEXT NOT NULL,
  DECISION_ON TEXT NOT NULL,
  PRIMARY KEY (METRIC_DATE, REQUEST_ID)
);
`);
}

interface AlertTypeCountRow {
  code: string;
  total: number;
}

// AB#ST-038, criterion 1: the stored fields a payment request needs for its shown status and its undecided state.
interface RequestRow {
  status: string | null;
  dueAt: string | null;
  decisionAt: string | null;
}

// AB#ST-038, criterion 1: a decision made on the snapshot day, with the values the capture stores for it.
interface DecisionRow {
  requestId: number;
  requestRef: string | null;
  decision: string | null;
  decisionBy: string | null;
  decisionAt: string;
}

// AB#ST-014, criteria 1-2; AB#ST-038, criteria 1-2 (BR-MET-06): replaces the snapshot of the given Eastern day with the current
// counts and the capture timestamp. Runs inside the caller's transaction (after the alerts were refreshed and the MPA schema
// exists). A failure throws, so the caller's transaction is rolled back and the failed capture is logged by the nightly chain.
export function storeAlertMetricsSnapshot(db: DatabaseSync, metricDate: string, capturedAt: Date = new Date()): void {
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

  // AB#ST-038, criterion 1: the timestamp of this capture (the instant the run takes the counts).
  db.prepare(
    `INSERT INTO GMPA_METRIC_CAPTURE (METRIC_DATE, CAPTURED_AT) VALUES (?, ?)
     ON CONFLICT (METRIC_DATE) DO UPDATE SET CAPTURED_AT = excluded.CAPTURED_AT`
  ).run(metricDate, capturedAt.toISOString());

  // Criterion 2 (BR-MET-06): MPA status breakdown, total active and decisions. AB#ST-038, criterion 2: the statuses and the
  // undecided count use the same rules as the Payment Request Alerts report (displayRequestStatus, isDecidedRequest), so the
  // counts match the report. Every status of the report is stored, zero when no request has it.
  db.prepare('DELETE FROM GMPA_MPA_METRIC WHERE METRIC_DATE = ?').run(metricDate);
  const insertMpaMetric = db.prepare(
    'INSERT INTO GMPA_MPA_METRIC (METRIC_DATE, MPA_METRIC_CODE, STATUS, METRIC_COUNT) VALUES (?, ?, ?, ?)'
  );
  const { displayRequestStatus, isDecidedRequest } = paymentRequestAlertsModule();
  const statusCounts = new Map<string, number>(
    paymentRequestAlertsReportModule().PR_ALERT_STATUSES.map((label): [string, number] => [label, 0])
  );
  const requests = db
    .prepare(
      `SELECT STATUS AS status, DUE_AT AS dueAt, DECISION_AT AS decisionAt FROM PAM_WF_PAYMENT_REQUEST`
    )
    .all() as unknown as RequestRow[];
  let totalActive = 0;
  for (const row of requests) {
    const input = {
      status: String(row.status ?? ''),
      decision: row.decisionAt === null || row.decisionAt === undefined ? '' : String(row.decisionAt),
      dueAt: row.dueAt === null || row.dueAt === undefined ? '' : String(row.dueAt),
    };
    const shown = displayRequestStatus(input, capturedAt);
    statusCounts.set(shown, (statusCounts.get(shown) ?? 0) + 1);
    // Total Active = the undecided requests (the Payment Request Alerts report tile).
    if (!isDecidedRequest(input)) totalActive += 1;
  }
  for (const [label, total] of statusCounts) insertMpaMetric.run(metricDate, MPA_METRIC_STATUS, label, total);
  insertMpaMetric.run(metricDate, MPA_METRIC_TOTAL_ACTIVE, '', totalActive);

  // AB#ST-038, criterion 1 (BR-MET-06): decisions made on the snapshot day (Eastern), from the decision time stored with each
  // decided request. Each one is stored with its Decision (the stored status), Decision By (the decision user) and Decision On
  // (the decision time). The DECISIONS count is the number of those decisions.
  db.prepare('DELETE FROM GMPA_MPA_DECISION WHERE METRIC_DATE = ?').run(metricDate);
  const decisions = db
    .prepare(
      `SELECT ID AS requestId, REQUEST_REF AS requestRef, STATUS AS decision, DECISION_USER AS decisionBy, DECISION_AT AS decisionAt
       FROM PAM_WF_PAYMENT_REQUEST
       WHERE DECISION_AT IS NOT NULL AND DECISION_AT <> ''
       ORDER BY ID`
    )
    .all() as unknown as DecisionRow[];
  const insertDecision = db.prepare(
    'INSERT INTO GMPA_MPA_DECISION (METRIC_DATE, REQUEST_ID, REQUEST_REF, DECISION, DECISION_BY, DECISION_ON) VALUES (?, ?, ?, ?, ?, ?)'
  );
  let decided = 0;
  for (const row of decisions) {
    const at = Date.parse(row.decisionAt);
    if (Number.isNaN(at) || zonedDate(new Date(at)) !== metricDate) continue;
    insertDecision.run(
      metricDate,
      Number(row.requestId),
      String(row.requestRef ?? ''),
      String(row.decision ?? ''),
      String(row.decisionBy ?? ''),
      String(row.decisionAt)
    );
    decided += 1;
  }
  insertMpaMetric.run(metricDate, MPA_METRIC_DECISIONS, '', decided);
}
