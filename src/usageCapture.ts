import { DatabaseSync } from 'node:sqlite';
import { ensureLoginSchema } from './signIn';
import { ensureActivitySchema } from './userActivity';
import { ensureUserAccountSchema } from './userMetrics';

// AB#ST-012 (FR-MET-01): the daily usage capture. Run once a day by `npm run usage-capture` (see usageCaptureCli.ts).
// - NEXUS_USER_LOGIN: every sign-in and sign-out of pam_login_event not yet captured (logins and logouts).
// - NEXUS_USER_ACTIVITY: every activity of pam_user_activity not yet captured (site page usage, record usage and exports).
// - NEXUS_USER_MANAGEMENT: every user-management change of pam_user_management_event not yet captured (a license group
//   added or removed, or an account status changed). The changes are written by the user-management write path
//   (recordUserAccount in userMetrics.ts) when they happen, so changes between two captures are not lost.
// - NEXUS_USER_LICENSE: refreshed from pam_user_account_group, one row per license group (active, inactive and total users).
// The copies are keyed by the source row id (SOURCE_ID, unique), so a run that repeats writes nothing twice.
// All writes of one run are one transaction: a failed run leaves the tables as they were.

export interface UsageCaptureCounts {
  logins: number;
  activity: number;
  management: number;
  licenseGroups: number;
}

// AB#ST-012, criterion 1: the four NEXUS tables (created on first use, like the other PAM tables).
export function ensureUsageCaptureSchema(db: DatabaseSync): void {
  db.exec(`
CREATE TABLE IF NOT EXISTS NEXUS_USER_LOGIN (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  SOURCE_ID INTEGER NOT NULL UNIQUE,
  EVENT TEXT NOT NULL,
  RESULT TEXT NOT NULL,
  USER_EMAIL TEXT NOT NULL,
  OCCURRED_AT TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS NEXUS_USER_ACTIVITY (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  SOURCE_ID INTEGER NOT NULL UNIQUE,
  ACTIVITY TEXT NOT NULL,
  DETAIL TEXT NOT NULL,
  USER_EMAIL TEXT NOT NULL,
  OCCURRED_AT TEXT NOT NULL,
  ENVIRONMENT TEXT NOT NULL DEFAULT '',
  SITE_URL_STUB TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS NEXUS_USER_MANAGEMENT (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  SOURCE_ID INTEGER NOT NULL UNIQUE,
  USER_EMAIL TEXT NOT NULL,
  LICENSE_GROUP TEXT NOT NULL,
  CHANGE_TYPE TEXT NOT NULL,
  STATUS TEXT NOT NULL,
  CAPTURED_AT TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS NEXUS_USER_MANAGEMENT_KEY ON NEXUS_USER_MANAGEMENT (USER_EMAIL, LICENSE_GROUP);
CREATE TABLE IF NOT EXISTS NEXUS_USER_LICENSE (
  LICENSE_GROUP TEXT PRIMARY KEY,
  ACTIVE_USERS INTEGER NOT NULL,
  INACTIVE_USERS INTEGER NOT NULL,
  TOTAL_USERS INTEGER NOT NULL,
  CAPTURED_AT TEXT NOT NULL
);
`);
}

// The highest source row id already captured (0 when none).
function captured(db: DatabaseSync, table: string): number {
  const row = db.prepare(`SELECT COALESCE(MAX(SOURCE_ID), 0) AS n FROM ${table}`).get() as unknown as { n: number };
  return Number(row.n);
}

// AB#ST-012, criterion 1: logins and logouts, copied from pam_login_event.
function captureLogins(db: DatabaseSync): number {
  const rows = db
    .prepare(
      `SELECT id, event, result, user_email AS userEmail, occurred_at AS occurredAt
       FROM pam_login_event WHERE id > ? ORDER BY id`
    )
    .all(captured(db, 'NEXUS_USER_LOGIN')) as unknown as {
    id: number;
    event: string;
    result: string;
    userEmail: string;
    occurredAt: string;
  }[];
  const insert = db.prepare(
    'INSERT OR IGNORE INTO NEXUS_USER_LOGIN (SOURCE_ID, EVENT, RESULT, USER_EMAIL, OCCURRED_AT) VALUES (?, ?, ?, ?, ?)'
  );
  for (const r of rows) {
    insert.run(Number(r.id), String(r.event), String(r.result), String(r.userEmail), String(r.occurredAt));
  }
  return rows.length;
}

// AB#ST-012, criterion 1: site page usage, record usage and exports, copied from pam_user_activity.
function captureActivity(db: DatabaseSync): number {
  const rows = db
    .prepare(
      `SELECT id, activity, detail, user_email AS userEmail, occurred_at AS occurredAt,
              environment, site_url_stub AS siteUrlStub
       FROM pam_user_activity WHERE id > ? ORDER BY id`
    )
    .all(captured(db, 'NEXUS_USER_ACTIVITY')) as unknown as {
    id: number;
    activity: string;
    detail: string;
    userEmail: string;
    occurredAt: string;
    environment: string;
    siteUrlStub: string;
  }[];
  const insert = db.prepare(
    `INSERT OR IGNORE INTO NEXUS_USER_ACTIVITY
       (SOURCE_ID, ACTIVITY, DETAIL, USER_EMAIL, OCCURRED_AT, ENVIRONMENT, SITE_URL_STUB) VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const r of rows) {
    insert.run(
      Number(r.id),
      String(r.activity),
      String(r.detail),
      String(r.userEmail),
      String(r.occurredAt),
      String(r.environment ?? ''),
      String(r.siteUrlStub ?? '')
    );
  }
  return rows.length;
}

// AB#ST-012, criterion 1: user-management changes, copied from the change log pam_user_management_event (written when the
// memberships change). Only the changes not captured yet are copied.
function captureManagementChanges(db: DatabaseSync, now: Date): number {
  const rows = db
    .prepare(
      `SELECT id, user_email AS userEmail, license_group AS licenseGroup, change_type AS changeType, status
       FROM pam_user_management_event WHERE id > ? ORDER BY id`
    )
    .all(captured(db, 'NEXUS_USER_MANAGEMENT')) as unknown as {
    id: number;
    userEmail: string;
    licenseGroup: string;
    changeType: string;
    status: string;
  }[];
  const insert = db.prepare(
    `INSERT OR IGNORE INTO NEXUS_USER_MANAGEMENT
       (SOURCE_ID, USER_EMAIL, LICENSE_GROUP, CHANGE_TYPE, STATUS, CAPTURED_AT) VALUES (?, ?, ?, ?, ?, ?)`
  );
  for (const r of rows) {
    insert.run(
      Number(r.id),
      String(r.userEmail),
      String(r.licenseGroup),
      String(r.changeType),
      String(r.status),
      now.toISOString()
    );
  }
  return rows.length;
}

// AB#ST-012, criterion 1: NEXUS_USER_LICENSE is refreshed: every license group gets its current counts (BR-MET-02 rule:
// inactive is the rest of the group, so the total is every account of the group).
function refreshLicenseGroups(db: DatabaseSync, now: Date): number {
  const groups = db
    .prepare(
      `SELECT license_group AS licenseGroup,
              SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
              COUNT(*) AS total
       FROM pam_user_account_group GROUP BY license_group`
    )
    .all() as unknown as { licenseGroup: string; active: number; total: number }[];
  db.exec('DELETE FROM NEXUS_USER_LICENSE');
  const insert = db.prepare(
    `INSERT INTO NEXUS_USER_LICENSE (LICENSE_GROUP, ACTIVE_USERS, INACTIVE_USERS, TOTAL_USERS, CAPTURED_AT)
     VALUES (?, ?, ?, ?, ?)`
  );
  for (const g of groups) {
    const total = Number(g.total);
    const active = Number(g.active);
    insert.run(String(g.licenseGroup), active, total - active, total, now.toISOString());
  }
  return groups.length;
}

// AB#ST-050, criterion 3 (TR-JOB-03): the midnight refresh of NEXUS_USER_LICENSE on its own (the license counts are also
// refreshed by the daily capture). Returns the number of license groups written.
export function refreshUserLicenses(dbPath: string, now: Date = new Date()): number {
  const db = new DatabaseSync(dbPath);
  try {
    ensureUserAccountSchema(db);
    ensureUsageCaptureSchema(db);
    db.exec('BEGIN');
    try {
      const groups = refreshLicenseGroups(db, now);
      db.exec('COMMIT');
      return groups;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  } finally {
    db.close();
  }
}

// AB#ST-012, criteria 1: one daily capture run. Returns the number of rows written per table. Every value is a bound
// parameter; table names are fixed in code.
export function captureDailyUsage(dbPath: string, now: Date = new Date()): UsageCaptureCounts {
  const db = new DatabaseSync(dbPath);
  try {
    ensureLoginSchema(db);
    ensureActivitySchema(db);
    ensureUserAccountSchema(db);
    ensureUsageCaptureSchema(db);
    db.exec('BEGIN');
    try {
      const counts: UsageCaptureCounts = {
        logins: captureLogins(db),
        activity: captureActivity(db),
        management: captureManagementChanges(db, now),
        licenseGroups: refreshLicenseGroups(db, now),
      };
      db.exec('COMMIT');
      return counts;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  } finally {
    db.close();
  }
}
