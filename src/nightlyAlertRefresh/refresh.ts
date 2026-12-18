import { DatabaseSync } from 'node:sqlite';
import { ALERT_RULES } from './rules';
import { AlertRule, AlertSubjectKind, calculatedColumnsModule, ensureAlertMetricSchema, ensureMpaIntakeSchema, selectAll, sf425ReportTileCounts, storeAlertMetricsSnapshot, zonedDate } from './shared';

// AB#ST-012, criterion 1: the alert store. GMPA_ALERT holds the active alerts only; a cleared alert is removed from it
// and kept in GMPA_ALERT_EVENT. The unique key gives one row per alert on its subject.
// AB#ST-046, criterion 1 (TR-DAT-08): each GMPA_ALERT row references its type by ALERT_TYPE_ID -> GMPA_ALERT_TYPE.ID. The
// type code (ALERT_TYPE_CODE) is kept alongside it, so existing readers of the code still work.
export function ensureAlertSchema(db: DatabaseSync): void {
  db.exec(`
CREATE TABLE IF NOT EXISTS GMPA_ALERT_TYPE (
  ID INTEGER NULL,
  CODE TEXT PRIMARY KEY,
  NAME TEXT NOT NULL,
  SUBJECT_KIND TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS GMPA_ALERT (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  ALERT_TYPE_ID INTEGER NULL REFERENCES GMPA_ALERT_TYPE (ID),
  ALERT_TYPE_CODE TEXT NOT NULL,
  SUBJECT_KIND TEXT NOT NULL,
  SUBJECT_KEY TEXT NOT NULL,
  GRANT_FAIN TEXT NULL,
  RAISED_AT TEXT NOT NULL,
  UNIQUE (ALERT_TYPE_CODE, SUBJECT_KIND, SUBJECT_KEY)
);
CREATE TABLE IF NOT EXISTS GMPA_ALERT_EVENT (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  ALERT_TYPE_CODE TEXT NOT NULL,
  SUBJECT_KIND TEXT NOT NULL,
  SUBJECT_KEY TEXT NOT NULL,
  GRANT_FAIN TEXT NULL,
  EVENT_TYPE TEXT NOT NULL CHECK (EVENT_TYPE IN ('RAISED', 'CLEARED')),
  EVENT_AT TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS grant_sf425_report (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  grant_id INTEGER NOT NULL,
  document_number TEXT NOT NULL,
  submit_date TEXT NULL,
  due_date TEXT NULL,
  agency_review_date TEXT NULL,
  status TEXT NULL
);
`);
  // AB#ST-023, BR-ALR-32: databases created before the SF-425 Review rule lack the agency review date and status columns.
  const sf425Columns = new Set(selectAll<{ name: string }>(db, 'PRAGMA table_info(grant_sf425_report)').map((c) => c.name));
  if (!sf425Columns.has('agency_review_date')) db.exec('ALTER TABLE grant_sf425_report ADD COLUMN agency_review_date TEXT NULL');
  if (!sf425Columns.has('status')) db.exec('ALTER TABLE grant_sf425_report ADD COLUMN status TEXT NULL');
  // AB#ST-046, criterion 1: databases created before ALERT_TYPE_ID get the ID on the type table (numbered in code order, so each
  // existing type gets a distinct ID) and the reference on the alert table, filled from the type code.
  const typeColumns = new Set(selectAll<{ name: string }>(db, 'PRAGMA table_info(GMPA_ALERT_TYPE)').map((c) => c.name));
  if (!typeColumns.has('ID')) {
    db.exec('ALTER TABLE GMPA_ALERT_TYPE ADD COLUMN ID INTEGER NULL');
    db.exec(
      `UPDATE GMPA_ALERT_TYPE SET ID = (SELECT COUNT(*) FROM GMPA_ALERT_TYPE t2 WHERE t2.CODE <= GMPA_ALERT_TYPE.CODE) WHERE ID IS NULL`
    );
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS UX_GMPA_ALERT_TYPE_ID ON GMPA_ALERT_TYPE (ID)');
  const alertColumns = new Set(selectAll<{ name: string }>(db, 'PRAGMA table_info(GMPA_ALERT)').map((c) => c.name));
  if (!alertColumns.has('ALERT_TYPE_ID')) {
    db.exec('ALTER TABLE GMPA_ALERT ADD COLUMN ALERT_TYPE_ID INTEGER NULL REFERENCES GMPA_ALERT_TYPE (ID)');
    db.exec(
      `UPDATE GMPA_ALERT SET ALERT_TYPE_ID = (SELECT t.ID FROM GMPA_ALERT_TYPE t WHERE t.CODE = GMPA_ALERT.ALERT_TYPE_CODE) WHERE ALERT_TYPE_ID IS NULL`
    );
  }
}

export interface AlertRefreshResult {
  // Alerts raised by this run (new active rows).
  raised: number;
  // Alerts cleared by this run (rows removed from GMPA_ALERT).
  cleared: number;
  // Active alerts after this run.
  active: number;
}

interface Calculated {
  typeCode: string;
  subjectKind: AlertSubjectKind;
  subjectKey: string;
  grantFain: string | null;
}

interface StoredAlert {
  typeCode: string;
  subjectKind: string;
  subjectKey: string;
  grantFain: string | null;
}

function alertKey(typeCode: string, subjectKind: string, subjectKey: string): string {
  return JSON.stringify([typeCode, subjectKind, subjectKey]);
}

// AB#ST-012, criterion 1: recalculates every alert, stores the active ones in GMPA_ALERT and records each raised or
// cleared alert in GMPA_ALERT_EVENT. The whole run is one transaction, so a failure leaves the stored alerts unchanged.
export function refreshNightlyAlerts(
  dbPath: string,
  now: Date = new Date(),
  rules: readonly AlertRule[] = ALERT_RULES
): AlertRefreshResult {
  const db = new DatabaseSync(dbPath);
  try {
    ensureAlertSchema(db);
    // AB#ST-014: the metric tables and the MPA request table (read by the snapshot) must exist before the transaction.
    ensureAlertMetricSchema(db);
    ensureMpaIntakeSchema(db);
    // AB#ST-042, criterion 1: the CALC_ columns of the grant and PMS line tables exist before the transaction.
    calculatedColumnsModule().ensureCalculatedColumnSchema(db);
    const at = now.toISOString();

    // Recalculate every rule first (reads only).
    const current = new Map<string, Calculated>();
    for (const rule of rules) {
      if (rule.superseded) continue;
      for (const c of rule.evaluate(db, now)) {
        const key = alertKey(rule.code, rule.subjectKind, c.subjectKey);
        if (!current.has(key)) {
          current.set(key, {
            typeCode: rule.code,
            subjectKind: rule.subjectKind,
            subjectKey: c.subjectKey,
            grantFain: c.grantFain,
          });
        }
      }
    }

    db.exec('BEGIN');
    try {
      // AB#ST-046, criterion 1: a new type takes the next ID; an existing type keeps its ID.
      const upsertType = db.prepare(
        `INSERT INTO GMPA_ALERT_TYPE (ID, CODE, NAME, SUBJECT_KIND)
         VALUES ((SELECT COALESCE(MAX(ID), 0) + 1 FROM GMPA_ALERT_TYPE), ?, ?, ?)
         ON CONFLICT (CODE) DO UPDATE SET NAME = excluded.NAME, SUBJECT_KIND = excluded.SUBJECT_KIND`
      );
      for (const rule of rules) upsertType.run(rule.code, rule.name, rule.subjectKind);

      // AB#P-06, criterion 7: only the stored alerts of the types this run calculates are read, so the run never clears or
      // re-creates an alert of another type. Superseded rules are not calculated, so their stored alerts are not in the set.
      // Filtered in SQL.
      const ruleCodes = [...new Set(rules.filter((r) => !r.superseded).map((r) => r.code))];
      const storedRows = db
        .prepare(
          `SELECT ALERT_TYPE_CODE AS typeCode, SUBJECT_KIND AS subjectKind, SUBJECT_KEY AS subjectKey, GRANT_FAIN AS grantFain
           FROM GMPA_ALERT WHERE ALERT_TYPE_CODE IN (${ruleCodes.map(() => '?').join(', ')})`
        )
        .all(...ruleCodes) as unknown as StoredAlert[];
      const stored: StoredAlert[] = storedRows;
      const storedKeys = new Set(stored.map((s) => alertKey(s.typeCode, s.subjectKind, s.subjectKey)));

      // AB#ST-046, criterion 1: the alert row references its type by ALERT_TYPE_ID (the type was upserted above in this transaction).
      const insertAlert = db.prepare(
        `INSERT INTO GMPA_ALERT (ALERT_TYPE_ID, ALERT_TYPE_CODE, SUBJECT_KIND, SUBJECT_KEY, GRANT_FAIN, RAISED_AT)
         VALUES ((SELECT ID FROM GMPA_ALERT_TYPE WHERE CODE = ?), ?, ?, ?, ?, ?)`
      );
      const deleteAlert = db.prepare(
        'DELETE FROM GMPA_ALERT WHERE ALERT_TYPE_CODE = ? AND SUBJECT_KIND = ? AND SUBJECT_KEY = ?'
      );
      const insertEvent = db.prepare(
        `INSERT INTO GMPA_ALERT_EVENT (ALERT_TYPE_CODE, SUBJECT_KIND, SUBJECT_KEY, GRANT_FAIN, EVENT_TYPE, EVENT_AT)
         VALUES (?, ?, ?, ?, ?, ?)`
      );

      // AB#ST-012, criterion 2: a raised alert gets a RAISED event.
      let raised = 0;
      for (const [key, c] of current) {
        if (storedKeys.has(key)) continue;
        insertAlert.run(c.typeCode, c.typeCode, c.subjectKind, c.subjectKey, c.grantFain, at);
        insertEvent.run(c.typeCode, c.subjectKind, c.subjectKey, c.grantFain, 'RAISED', at);
        raised += 1;
      }

      // AB#ST-012, criterion 2: a stored alert no longer calculated is cleared and gets a CLEARED event.
      let cleared = 0;
      for (const s of stored) {
        if (current.has(alertKey(s.typeCode, s.subjectKind, s.subjectKey))) continue;
        deleteAlert.run(s.typeCode, s.subjectKind, s.subjectKey);
        insertEvent.run(s.typeCode, s.subjectKind, s.subjectKey, s.grantFain, 'CLEARED', at);
        cleared += 1;
      }

      // AB#ST-042, criterion 1 (TR-DAT-04): the CALC_ columns are filled after the alerts are stored, so CALC_ALERT_COUNT
      // reflects this run's alerts. Same transaction, so a failed run leaves them unchanged.
      calculatedColumnsModule().refreshCalculatedColumns(db);

      // AB#ST-014, criteria 1-2 (FR-ALR-03, BR-MET-06): the daily snapshot is stored after the refresh, in the same transaction.
      // AB#ST-038, criterion 1: the snapshot is stamped with the run time.
      storeAlertMetricsSnapshot(db, zonedDate(now), now);

      db.exec('COMMIT');
      return { raised, cleared, active: current.size };
    } catch (e) {
      db.exec('ROLLBACK');
      // AB#ST-038, criterion 3 (BR-MET-06): a failed run (including a failed metrics capture) is logged. The error text is not
      // logged, because it can contain database details; the run's stored data is unchanged after the rollback.
      console.error(`Nightly alert refresh and metrics capture failed for ${zonedDate(now)}; the changes were rolled back.`);
      throw e;
    }
  } finally {
    db.close();
  }
}

// AB#ST-024, criterion 2 (BR-ALR-33): the SF-425 report tile counts (Submissions Overdue, Submissions Overdue 14+ Days,
// Approvals Overdue, Approvals Overdue 14+ Days) from the stored active alerts, using the tile-to-alert mapping in
// alertCatalogue.ts. The alert type name is the name the rule is stored under in GMPA_ALERT_TYPE.
export function sf425ReportTiles(db: DatabaseSync): { tile: string; count: number }[] {
  ensureAlertSchema(db);
  const names = selectAll<{ name: string }>(
    db,
    `SELECT t.NAME AS name FROM GMPA_ALERT a JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE`
  ).map((r) => String(r.name));
  return sf425ReportTileCounts(names);
}
