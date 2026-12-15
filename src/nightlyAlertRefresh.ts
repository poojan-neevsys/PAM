import { DatabaseSync } from 'node:sqlite';
import { ensureAlertMetricSchema, storeAlertMetricsSnapshot, zonedDate } from './alertMetricsSnapshot';
import { ensureMpaIntakeSchema } from './mpaIntake';

// AB#ST-012 (FR-ALR-01, PF-09): the nightly alert refresh. After the nightly load every alert is recalculated, the
// active alerts are stored in GMPA_ALERT (one row per alert on a grant, document number, SF-425 report, application or
// recipient), and each alert raised or cleared by the run is recorded in GMPA_ALERT_EVENT.
// AB#ST-013, criterion 1: payment request alerts (BR-MPA-70) are not part of this refresh; they are calculated live from
// the due time and status (paymentRequestAlerts.ts, contactStore.ts).
// Assumption: the BR-ALR rule text and GMPA_METRIC are not in the repository, so the alert types below are demo rules
// over grant_record, grant_assignment, grant_pms_fco_line (documents and SF-425 reports), grant_paa and grant_ncc
// (applications). There is no SF-425 table, so an SF-425 report is identified by its grant (FAIN) and fiscal year on
// the PMS financial lines. A rule is added by adding an entry to ALERT_RULES.

export type AlertSubjectKind = 'GRANT' | 'DOCUMENT' | 'SF425' | 'APPLICATION' | 'RECIPIENT';

// One alert found by a rule: the subject it is on and, when known, the grant (FAIN) it belongs to.
export interface AlertCandidate {
  subjectKey: string;
  grantFain: string | null;
}

export interface AlertRule {
  code: string;
  name: string;
  subjectKind: AlertSubjectKind;
  evaluate(db: DatabaseSync): AlertCandidate[];
}

interface FainRow {
  fain: string;
}

interface RecipientRow {
  recipient: string;
}

function selectAll<T>(db: DatabaseSync, sql: string): T[] {
  return db.prepare(sql).all() as unknown as T[];
}

// AB#ST-012, criterion 1: the rules recalculated on every run (demo rules, see the note above).
export const ALERT_RULES: readonly AlertRule[] = [
  {
    code: 'CLOSED_GRANT',
    name: 'Closed Grant',
    subjectKind: 'GRANT',
    evaluate: (db) =>
      // AB#ST-017, criterion 3: a closed grant is stored as CLOSED or as the PMS code C (same rule as contactStore.ts).
      selectAll<FainRow>(db, "SELECT fain AS fain FROM grant_record WHERE UPPER(TRIM(status)) IN ('CLOSED', 'C') ORDER BY fain").map((r) => ({
        subjectKey: r.fain,
        grantFain: r.fain,
      })),
  },
  {
    code: 'ACTIVE_GRANT_NO_GMS',
    name: 'Active Grant Without GMS',
    subjectKind: 'GRANT',
    evaluate: (db) =>
      selectAll<FainRow>(
        db,
        `SELECT g.fain AS fain FROM grant_record g
         WHERE g.status = 'ACTIVE'
           AND NOT EXISTS (
             SELECT 1 FROM grant_assignment a
             WHERE a.grant_id = g.id AND a.role = 'GMS' AND TRIM(COALESCE(a.name, '')) <> ''
           )
         ORDER BY g.fain`
      ).map((r) => ({ subjectKey: r.fain, grantFain: r.fain })),
  },
  {
    code: 'RECIPIENT_CLOSED_GRANT',
    name: 'Recipient With Closed Grant',
    subjectKind: 'RECIPIENT',
    evaluate: (db) =>
      selectAll<RecipientRow>(
        db,
        "SELECT recipient AS recipient FROM grant_record WHERE UPPER(TRIM(status)) IN ('CLOSED', 'C') AND recipient IS NOT NULL GROUP BY recipient ORDER BY recipient"
      ).map((r) => ({ subjectKey: r.recipient, grantFain: null })),
  },
  // AB#ST-012, criterion 1: document number alert. A document number can sit on several grants (BR-GEN-12), so the
  // candidate has no single grant.
  {
    code: 'DOCUMENT_CLOSED',
    name: 'Closed Document Number',
    subjectKind: 'DOCUMENT',
    evaluate: (db) =>
      selectAll<{ documentNumber: string }>(
        db,
        `SELECT document_number AS documentNumber FROM grant_pms_fco_line
         WHERE document_status = 'CLOSED' AND TRIM(document_number) <> ''
         GROUP BY document_number ORDER BY document_number`
      ).map((r) => ({ subjectKey: r.documentNumber, grantFain: null })),
  },
  // AB#ST-012, criterion 1: SF-425 report alert, one report per grant and fiscal year with an open PMS line.
  // AB#ST-017, criterion 3: no alert is raised on a CLOSED grant (only CLOSED_GRANT itself is an exception).
  {
    code: 'SF425_OPEN',
    name: 'Open SF-425 Report',
    subjectKind: 'SF425',
    evaluate: (db) =>
      selectAll<{ fain: string; fy: string }>(
        db,
        `SELECT g.fain AS fain, f.fy AS fy FROM grant_pms_fco_line f
         JOIN grant_record g ON g.id = f.grant_id
         WHERE f.document_status = 'OPEN' AND TRIM(f.fy) <> '' AND UPPER(TRIM(COALESCE(g.status, ''))) NOT IN ('CLOSED', 'C')
         GROUP BY g.fain, f.fy ORDER BY g.fain, f.fy`
      ).map((r) => ({ subjectKey: `${r.fain} FY${r.fy}`, grantFain: r.fain })),
  },
  // AB#ST-012, criterion 1: application alert for an open Post-Award Amendment or Non-Competing Continuation.
  // AB#ST-017, criterion 3: applications on a CLOSED grant do not raise an alert.
  {
    code: 'APPLICATION_OPEN',
    name: 'Open Application',
    subjectKind: 'APPLICATION',
    evaluate: (db) =>
      selectAll<{ applicationNumber: string; fain: string }>(
        db,
        `SELECT p.application_number AS applicationNumber, g.fain AS fain FROM grant_paa p
           JOIN grant_record g ON g.id = p.grant_id
           WHERE p.status = 'Open' AND TRIM(p.application_number) <> '' AND UPPER(TRIM(COALESCE(g.status, ''))) NOT IN ('CLOSED', 'C')
         UNION
         SELECT n.application_number AS applicationNumber, g.fain AS fain FROM grant_ncc n
           JOIN grant_record g ON g.id = n.grant_id
           WHERE n.status = 'Open' AND TRIM(n.application_number) <> '' AND UPPER(TRIM(COALESCE(g.status, ''))) NOT IN ('CLOSED', 'C')
         ORDER BY applicationNumber`
      ).map((r) => ({ subjectKey: r.applicationNumber, grantFain: r.fain })),
  },
];

// AB#ST-012, criterion 1: the alert store. GMPA_ALERT holds the active alerts only; a cleared alert is removed from it
// and kept in GMPA_ALERT_EVENT. The unique key gives one row per alert on its subject.
export function ensureAlertSchema(db: DatabaseSync): void {
  db.exec(`
CREATE TABLE IF NOT EXISTS GMPA_ALERT_TYPE (
  CODE TEXT PRIMARY KEY,
  NAME TEXT NOT NULL,
  SUBJECT_KIND TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS GMPA_ALERT (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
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
`);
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
    const at = now.toISOString();

    // Recalculate every rule first (reads only).
    const current = new Map<string, Calculated>();
    for (const rule of rules) {
      for (const c of rule.evaluate(db)) {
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
      const upsertType = db.prepare(
        `INSERT INTO GMPA_ALERT_TYPE (CODE, NAME, SUBJECT_KIND) VALUES (?, ?, ?)
         ON CONFLICT (CODE) DO UPDATE SET NAME = excluded.NAME, SUBJECT_KIND = excluded.SUBJECT_KIND`
      );
      for (const rule of rules) upsertType.run(rule.code, rule.name, rule.subjectKind);

      const stored = selectAll<{ typeCode: string; subjectKind: string; subjectKey: string; grantFain: string | null }>(
        db,
        `SELECT ALERT_TYPE_CODE AS typeCode, SUBJECT_KIND AS subjectKind, SUBJECT_KEY AS subjectKey, GRANT_FAIN AS grantFain
         FROM GMPA_ALERT`
      ) as StoredAlert[];
      const storedKeys = new Set(stored.map((s) => alertKey(s.typeCode, s.subjectKind, s.subjectKey)));

      const insertAlert = db.prepare(
        'INSERT INTO GMPA_ALERT (ALERT_TYPE_CODE, SUBJECT_KIND, SUBJECT_KEY, GRANT_FAIN, RAISED_AT) VALUES (?, ?, ?, ?, ?)'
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
        insertAlert.run(c.typeCode, c.subjectKind, c.subjectKey, c.grantFain, at);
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

      // AB#ST-014, criteria 1-2 (FR-ALR-03, BR-MET-06): the daily snapshot is stored after the refresh, in the same transaction.
      storeAlertMetricsSnapshot(db, zonedDate(now));

      db.exec('COMMIT');
      return { raised, cleared, active: current.size };
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  } finally {
    db.close();
  }
}
