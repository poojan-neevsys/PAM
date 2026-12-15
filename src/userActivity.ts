import { DatabaseSync } from 'node:sqlite';

// AB#ST-025, criterion 6 (FR-MGT-05): every export is recorded as a user activity event in pam_user_activity.
// The table is created on first use, like pam_login_event (see signIn.ts).

export type UserActivity = 'export';

function ensureActivitySchema(db: DatabaseSync): void {
  db.exec(`CREATE TABLE IF NOT EXISTS pam_user_activity (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activity TEXT NOT NULL,
    detail TEXT NOT NULL,
    user_email TEXT NOT NULL,
    occurred_at TEXT NOT NULL
  )`);
}

// AB#ST-025, criterion 6: one row per user activity (the activity, a short detail, the user and the time in UTC).
export function recordUserActivity(
  dbPath: string,
  activity: UserActivity,
  detail: string,
  userEmail: string,
  now: Date = new Date()
): void {
  const db = new DatabaseSync(dbPath);
  try {
    ensureActivitySchema(db);
    db.prepare('INSERT INTO pam_user_activity (activity, detail, user_email, occurred_at) VALUES (?, ?, ?, ?)').run(
      activity,
      detail.slice(0, 200),
      userEmail.slice(0, 254),
      now.toISOString()
    );
  } finally {
    db.close();
  }
}
