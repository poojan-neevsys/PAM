import { DatabaseSync } from 'node:sqlite';
import { ensureAlertMetricSchema, storeAlertMetricsSnapshot, zonedDate } from './alertMetricsSnapshot';
import { ensureMpaIntakeSchema } from './mpaIntake';
import { isActiveAssignment, parseRoles } from './contactStore';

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
  // AB#ST-018, BR-ALR-10: a superseded rule is kept in the list but is not calculated, because another rule raises the
  // same alert (so the same missing role never gives two alerts). Any stored alert of the rule is cleared by the run.
  superseded?: boolean;
  // The refresh time is passed in so that date-based rules (active assignments, BR-ASG-01) use the run's day.
  evaluate(db: DatabaseSync, now?: Date): AlertCandidate[];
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

interface GrantIdRow {
  id: number;
  fain: string;
}

interface AssignmentRoleRow {
  grantId: number;
  role: string;
  startDate: string | null;
  endDate: string | null;
}

// AB#ST-018, BR-ALR-10 (criteria 1-3): the grants that are not CLOSED and have no active assignment with the role.
// An assignment is active by BR-ASG-01 (isActiveAssignment on the run's Eastern day). The stored assignments have no
// active flag, so every stored assignment with a name is treated as flagged active (assumption).
function grantsMissingRole(db: DatabaseSync, role: string, now: Date): FainRow[] {
  const today = zonedDate(now);
  const grants = selectAll<GrantIdRow>(
    db,
    `SELECT id AS id, fain AS fain FROM grant_record
     WHERE UPPER(TRIM(COALESCE(status, ''))) NOT IN ('CLOSED', 'C')
     ORDER BY fain`
  );
  const assignments = selectAll<AssignmentRoleRow>(
    db,
    `SELECT grant_id AS grantId, role AS role, start_date AS startDate, end_date AS endDate FROM grant_assignment
     WHERE TRIM(COALESCE(name, '')) <> ''`
  );
  const rolesByGrant = new Map<number, Set<string>>();
  for (const a of assignments) {
    if (!isActiveAssignment({ active: true, startDate: a.startDate, endDate: a.endDate }, today)) continue;
    const held = rolesByGrant.get(a.grantId) ?? new Set<string>();
    for (const r of parseRoles(a.role)) held.add(r.toUpperCase());
    rolesByGrant.set(a.grantId, held);
  }
  return grants
    .filter((g) => !(rolesByGrant.get(g.id)?.has(role) ?? false))
    .map((g) => ({ fain: g.fain }));
}

// AB#ST-018, BR-ALR-10: one "No <role>" alert per grant that is not CLOSED and has no active assignment with the role.
function missingRoleRule(code: string, name: string, role: string): AlertRule {
  return {
    code,
    name,
    subjectKind: 'GRANT',
    evaluate: (db, now = new Date()) =>
      grantsMissingRole(db, role, now).map((r) => ({ subjectKey: r.fain, grantFain: r.fain })),
  };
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
    // AB#ST-018, BR-ALR-10: superseded by NO_GMS, which covers every grant that is not CLOSED (including ACTIVE ones).
    superseded: true,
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
  // AB#ST-018, BR-ALR-10: one alert per missing assignment role (No GMS / No GMO / No PO / No PAO) on a grant that is not CLOSED.
  missingRoleRule('NO_GMS', 'No GMS', 'GMS'),
  missingRoleRule('NO_GMO', 'No GMO', 'GMO'),
  missingRoleRule('NO_PO', 'No PO', 'PO'),
  missingRoleRule('NO_PAO', 'No PAO', 'PAO'),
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
