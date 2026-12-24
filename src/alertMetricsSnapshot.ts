import { DatabaseSync } from 'node:sqlite';
import type * as AlertCatalogue from './alertCatalogue';
import type * as CarryoverAlerts from './carryoverAlerts';
import type * as GrantMetricTiles from './grantMetricTiles';
import type * as PaymentRequestAlerts from './paymentRequestAlerts';
import type * as Alerts from './stores/alerts';

// AB#ST-014 (FR-ALR-03, BR-MET-06): the alert metrics snapshot, stored after the nightly alert refresh for the trend tiles
// and the 3- and 6-month charts. Called by refreshNightlyAlerts inside its transaction, so the counts match the stored alerts.
// AB#ST-038 (FR-ALR-03, BR-MET-06): the MPA figures are captured daily with a capture timestamp, and they use the same status
// rules as the Payment Request Alerts report, so the counts match that report.
// Assumption: GMPA_METRIC and the MPA metric table are not specified in the repository; their layout below is chosen here.
// Assumption: one snapshot per Eastern calendar day. A second run on the same day replaces that day's rows.

// Loading rule: this file is loaded from source by the unit tests as an ES module, where a relative import needs a file
// extension. The payment request rules are therefore required on first use (the same rule as nightlyAlertRefresh.ts).
function paymentRequestAlertsModule(): typeof PaymentRequestAlerts {
  return require('./paymentRequestAlerts');
}

function grantMetricTilesModule(): typeof GrantMetricTiles {
  return require('./grantMetricTiles');
}

function alertCatalogueModule(): typeof AlertCatalogue {
  return require('./alertCatalogue');
}

export const MPA_METRIC_STATUS = 'STATUS';
export const MPA_METRIC_TOTAL_ACTIVE = 'TOTAL_ACTIVE';
export const MPA_METRIC_DECISIONS = 'DECISIONS';

// AB#ST-038, criterion 1 (BR-MET-06): the statuses counted each day, in the order the story gives them. Every one gets a row,
// zero when no request has that status.
// Assumption: "Due in 1 Day" is the status the Payment Request Alerts report shows as "Due Soon" (the due-soon window of
// BR-MPA-04); the count is the report's Due Soon count.
export const MPA_METRIC_STATUSES: readonly string[] = [
  'In Progress',
  'Needs Routing',
  'Overdue',
  'Due in 1 Day',
  'Approved',
  'Rejected',
  'Cancelled',
];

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

// AB#ST-014, criteria 1-2; AB#ST-038, criterion 1: GMPA_METRIC holds the daily active-alert count per alert type; GMPA_MPA_METRIC
// holds the daily MPA figures (status breakdown, total active and decisions) with the time they were captured (CAPTURED_AT, ISO
// text). STATUS is '' for the figures that are not a status. GMPA_MPA_DECISION holds each decision of the day with its Decision By,
// Decision On and Decision (AB#ST-038, criterion 1).
export function ensureAlertMetricSchema(db: DatabaseSync): void {
  db.exec(`
CREATE TABLE IF NOT EXISTS GMPA_METRIC (
  METRIC_DATE TEXT NOT NULL,
  ALERT_TYPE_CODE TEXT NOT NULL,
  METRIC_COUNT INTEGER NOT NULL,
  PRIMARY KEY (METRIC_DATE, ALERT_TYPE_CODE)
);
CREATE TABLE IF NOT EXISTS GMPA_METRIC_LEVEL (
  METRIC_DATE TEXT NOT NULL,
  ALERT_TYPE_CODE TEXT NOT NULL,
  GROUP_LEVEL TEXT NOT NULL,
  METRIC_COUNT INTEGER NOT NULL,
  PRIMARY KEY (METRIC_DATE, ALERT_TYPE_CODE, GROUP_LEVEL)
);
CREATE TABLE IF NOT EXISTS GMPA_MPA_METRIC (
  METRIC_DATE TEXT NOT NULL,
  MPA_METRIC_CODE TEXT NOT NULL,
  STATUS TEXT NOT NULL,
  METRIC_COUNT INTEGER NOT NULL,
  CAPTURED_AT TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (METRIC_DATE, MPA_METRIC_CODE, STATUS)
);
CREATE TABLE IF NOT EXISTS GMPA_MPA_DECISION (
  METRIC_DATE TEXT NOT NULL,
  REQUEST_ID INTEGER NOT NULL,
  REQUEST_REF TEXT NOT NULL,
  DECISION_BY TEXT NOT NULL,
  DECISION_ON TEXT NOT NULL,
  DECISION TEXT NOT NULL,
  CAPTURED_AT TEXT NOT NULL,
  PRIMARY KEY (METRIC_DATE, REQUEST_ID)
);
`);
  // AB#ST-038, criterion 1: a metric table created before the capture timestamp existed gets the column added.
  const columns = db.prepare('PRAGMA table_info(GMPA_MPA_METRIC)').all() as unknown as { name: string }[];
  if (!columns.some((c) => c.name === 'CAPTURED_AT')) {
    db.exec("ALTER TABLE GMPA_MPA_METRIC ADD COLUMN CAPTURED_AT TEXT NOT NULL DEFAULT ''");
  }
}

// AB#R-49, criterion 2 (BR-MET-01): the counts of the Grants page alert tiles, saved each day (GROUP_LEVEL 'TILE', code = tile key), so
// the 30-day trend compares with a saved count. Counted as the page counts them: a grant holds the alerts of its FAIN and of its
// document numbers; the Assignment tile counts every grant that is not CLOSED, the others Open, Pending and Reopened grants.
export const TILE_LEVEL = 'TILE';
function storeGrantTileCounts(db: DatabaseSync, metricDate: string): void {
  const { SHOWN_ALERT } = alertCatalogueModule();
  const { alertIsOnGrant } = require('./stores/alerts') as typeof Alerts;
  const tables = db
    .prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name IN ('grant_record', 'grant_document_budget', 'grant_ffr_report')")
    .get() as unknown as { n: number };
  if (Number(tables.n) < 3) return; // a database without the grant tables has no grant tiles
  const count = db.prepare(
    `INSERT INTO GMPA_METRIC_LEVEL (METRIC_DATE, ALERT_TYPE_CODE, GROUP_LEVEL, METRIC_COUNT)
     SELECT ?, ?, '${TILE_LEVEL}', COUNT(DISTINCT id) FROM (
       SELECT g.id, g.status, t.NAME AS name FROM GMPA_ALERT a JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE
         JOIN grant_record g ON g.fain = a.GRANT_FAIN WHERE ${SHOWN_ALERT}
       UNION ALL
       SELECT g.id, g.status, t.NAME FROM GMPA_ALERT a JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE
         JOIN (SELECT grant_id, document_number FROM grant_document_budget UNION SELECT grant_id, document_number FROM grant_ffr_report) d
           ON d.document_number = a.SUBJECT_KEY
         JOIN grant_record g ON g.id = d.grant_id AND ${alertIsOnGrant('g')}
        WHERE a.SUBJECT_KIND IN ('SF425', 'DOCUMENT') AND ${SHOWN_ALERT}
     ) WHERE name IN (SELECT value FROM json_each(?))
         AND CASE WHEN ? THEN UPPER(TRIM(COALESCE(status, ''))) NOT IN ('CLOSED', 'C')
                  ELSE LOWER(TRIM(COALESCE(status, ''))) IN ('open', 'pending', 'reopened') END`
  );
  for (const t of grantMetricTilesModule().GRANT_ALERT_TILES) count.run(metricDate, t.key, JSON.stringify(t.alerts), t.key === 'assignment' ? 1 : 0);
  // AB#R-49, criterion 2 (AC2): the Carryover report tile is saved too, counted as its report counts it (grants not CLOSED with the
  // Carryover Available alert on their FAIN), so the 30-day trend has a saved count.
  const carryover = require('./carryoverAlerts') as typeof CarryoverAlerts;
  db.prepare(
    `INSERT INTO GMPA_METRIC_LEVEL (METRIC_DATE, ALERT_TYPE_CODE, GROUP_LEVEL, METRIC_COUNT)
     SELECT ?, ?, '${TILE_LEVEL}', COUNT(DISTINCT g.id)
       FROM GMPA_ALERT a JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE
       JOIN grant_record g ON g.fain = a.GRANT_FAIN
      WHERE LOWER(TRIM(t.NAME)) = LOWER(?) AND ${SHOWN_ALERT}
        AND UPPER(TRIM(COALESCE(g.status, ''))) NOT IN ('CLOSED', 'C')`
  ).run(metricDate, carryover.CARRYOVER_TILE_KEY, carryover.CARRYOVER_ALERT);
}

interface AlertTypeCountRow {
  code: string;
  total: number;
}

interface PaymentRequestMetricRow {
  id: number;
  ref: string | null;
  status: string | null;
  decision: string | null;
  dueAt: string | null;
  decisionAt: string | null;
  decisionBy: string | null;
}

// AB#ST-038, criterion 1 (BR-MET-06): the report's status name mapped to the status name the metric is stored under.
function metricStatusOf(reportStatus: string): string {
  return reportStatus === 'Due Soon' ? 'Due in 1 Day' : reportStatus;
}

// AB#ST-014, criteria 1-2; AB#ST-038, criteria 1-2: replaces the snapshot of the given Eastern day with the current counts,
// stamped with the capture time. Runs inside the caller's transaction (after the alerts were refreshed and the MPA schema exists).
// A failure throws, so the caller's transaction rolls back and the nightly chain logs the failed run (AB#ST-038, criterion 3).
export function storeAlertMetricsSnapshot(db: DatabaseSync, metricDate: string, capturedAt: Date = new Date()): void {
  const { RETIRED_ALERT_CODE, SHOWN_ALERT } = alertCatalogueModule();
  const capturedText = capturedAt.toISOString();
  // Criterion 1: daily counts per alert metric. Every alert type gets a row, zero when no alert is active.
  db.prepare('DELETE FROM GMPA_METRIC WHERE METRIC_DATE = ?').run(metricDate);
  const alertCounts = db
    .prepare(
      `SELECT t.CODE AS code, COUNT(a.ID) AS total
       FROM GMPA_ALERT_TYPE t
       LEFT JOIN GMPA_ALERT a ON a.ALERT_TYPE_CODE = t.CODE
       WHERE t.CODE <> '${RETIRED_ALERT_CODE}'
       GROUP BY t.CODE
       ORDER BY t.CODE`
    )
    .all() as unknown as AlertTypeCountRow[];
  const insertAlertCount = db.prepare(
    'INSERT INTO GMPA_METRIC (METRIC_DATE, ALERT_TYPE_CODE, METRIC_COUNT) VALUES (?, ?, ?)'
  );
  for (const row of alertCounts) insertAlertCount.run(metricDate, row.code, Number(row.total));

  // AB#ST-001, criterion 2 (AC2): the same alert type counted per group level. APPLICATION counts the alerts on an application;
  // GRANT counts the alerts that belong to a grant (GRANT_FAIN). NCC and PAA show both levels (alertMetrics.ts).
  db.prepare('DELETE FROM GMPA_METRIC_LEVEL WHERE METRIC_DATE = ?').run(metricDate);
  const insertLevelCount = db.prepare(
    'INSERT INTO GMPA_METRIC_LEVEL (METRIC_DATE, ALERT_TYPE_CODE, GROUP_LEVEL, METRIC_COUNT) VALUES (?, ?, ?, ?)'
  );
  const applicationCounts = db
    .prepare(
      `SELECT a.ALERT_TYPE_CODE AS code, COUNT(*) AS total FROM GMPA_ALERT a WHERE a.SUBJECT_KIND = 'APPLICATION' AND ${SHOWN_ALERT} GROUP BY ALERT_TYPE_CODE`
    )
    .all() as unknown as AlertTypeCountRow[];
  for (const row of applicationCounts) insertLevelCount.run(metricDate, row.code, 'APPLICATION', Number(row.total));
  const grantCounts = db
    .prepare(
      `SELECT a.ALERT_TYPE_CODE AS code, COUNT(*) AS total FROM GMPA_ALERT a
       WHERE a.GRANT_FAIN IS NOT NULL AND TRIM(a.GRANT_FAIN) <> '' AND ${SHOWN_ALERT} GROUP BY ALERT_TYPE_CODE`
    )
    .all() as unknown as AlertTypeCountRow[];
  for (const row of grantCounts) insertLevelCount.run(metricDate, row.code, 'GRANT', Number(row.total));

  storeGrantTileCounts(db, metricDate);

  // Criterion 2 (BR-MET-06): MPA status counts, total active and decisions, using the Payment Request Alerts report rules
  // (the shown status and the decided state, calculated at the capture time).
  db.prepare('DELETE FROM GMPA_MPA_METRIC WHERE METRIC_DATE = ?').run(metricDate);
  const insertMpaMetric = db.prepare(
    'INSERT INTO GMPA_MPA_METRIC (METRIC_DATE, MPA_METRIC_CODE, STATUS, METRIC_COUNT, CAPTURED_AT) VALUES (?, ?, ?, ?, ?)'
  );
  const { displayRequestStatus, isDecidedRequest } = paymentRequestAlertsModule();
  const requests = db
    .prepare(
      `SELECT ID AS id, COALESCE(REQUEST_REF, '') AS ref, STATUS AS status, DECISION_KEY AS decision, DUE_AT AS dueAt,
              DECISION_AT AS decisionAt, DECISION_USER AS decisionBy
       FROM PAM_WF_PAYMENT_REQUEST`
    )
    .all() as unknown as PaymentRequestMetricRow[];

  const byStatus = new Map<string, number>(MPA_METRIC_STATUSES.map((s) => [s, 0]));
  let totalActive = 0;
  let decided = 0;
  for (const r of requests) {
    const input = {
      status: String(r.status ?? '').trim(),
      decision: String(r.decision ?? '').trim(),
      dueAt: String(r.dueAt ?? '').trim(),
    };
    // AB#ST-038, criterion 2: the same shown status the report uses for the request.
    const shown = metricStatusOf(displayRequestStatus(input, capturedAt));
    if (byStatus.has(shown)) byStatus.set(shown, (byStatus.get(shown) ?? 0) + 1);
    // Total Active: the undecided requests, as the report's Total Active Payment Requests tile counts them.
    if (!isDecidedRequest(input)) totalActive += 1;
  }
  for (const s of MPA_METRIC_STATUSES) insertMpaMetric.run(metricDate, MPA_METRIC_STATUS, s, byStatus.get(s) ?? 0, capturedText);
  insertMpaMetric.run(metricDate, MPA_METRIC_TOTAL_ACTIVE, '', totalActive, capturedText);

  // AB#ST-038, criterion 1 (BR-MET-06): decisions made on the snapshot day (Eastern), from the decision time stored with each
  // decided request. Each one is stored with its Decision By, Decision On and Decision; the count is the number of those rows.
  db.prepare('DELETE FROM GMPA_MPA_DECISION WHERE METRIC_DATE = ?').run(metricDate);
  const insertDecision = db.prepare(
    `INSERT INTO GMPA_MPA_DECISION (METRIC_DATE, REQUEST_ID, REQUEST_REF, DECISION_BY, DECISION_ON, DECISION, CAPTURED_AT)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const r of requests) {
    const decisionAt = String(r.decisionAt ?? '').trim();
    if (decisionAt === '') continue;
    const at = Date.parse(decisionAt);
    if (Number.isNaN(at) || zonedDate(new Date(at)) !== metricDate) continue;
    decided += 1;
    insertDecision.run(
      metricDate,
      Number(r.id),
      String(r.ref ?? '').trim(),
      String(r.decisionBy ?? '').trim(),
      decisionAt,
      String(r.decision ?? '').trim(),
      capturedText
    );
  }
  insertMpaMetric.run(metricDate, MPA_METRIC_DECISIONS, '', decided, capturedText);
}
