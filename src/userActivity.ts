import { DatabaseSync } from 'node:sqlite';

// AB#ST-025, criterion 6 (FR-MGT-05): every export is recorded as a user activity event in pam_user_activity.
// The table is created on first use, like pam_login_event (see signIn.ts).
// This module has no relative imports at load time, so the tests can load it directly. The My PAM Activity reader is in
// myPamActivity.ts.

// AB#ST-002, criterion 2 (FR-MGT-05): page_visit and record_visit are written by the request gate for each page a signed-in
// user opens; a record_visit is a visit to one record (see isRecordPagePath).
export type UserActivity = 'export' | 'page_visit' | 'record_visit';

// AB#ST-002, criterion 2: the record pages (a grant, recipient, contact, payment request or sent email by its id).
const RECORD_PAGE_PATH = /^(\/grants\/\d+|\/recipient-detail|\/contact-detail|\/payment-requests\/(\d+|PA-\d{8}-\d{8})|\/sent-emails\/\d+)$/;

export function isRecordPagePath(pathname: string): boolean {
  return RECORD_PAGE_PATH.test(pathname);
}

// AB#ST-005, criterion 1: the Environment and Site URL Stub of this deployment, stored with each recorded activity.
// Read from the deployment configuration (PAM_ENVIRONMENT, PAM_SITE_URL_STUB). Assumption: when they are not set, the
// environment is "Development" and the site URL stub is "/".
export interface UserActivityContext {
  environment: string;
  siteUrlStub: string;
}

export function userActivityContext(): UserActivityContext {
  const environment = (process.env.PAM_ENVIRONMENT ?? '').trim().slice(0, 200) || 'Development';
  const siteUrlStub = (process.env.PAM_SITE_URL_STUB ?? '').trim().slice(0, 200) || '/';
  return { environment, siteUrlStub };
}

// AB#ST-002, criterion 2: exported so the User Metrics reader can create the table on first use.
// AB#ST-005, criterion 1: environment and site_url_stub are added to a table created before they existed.
export function ensureActivitySchema(db: DatabaseSync): void {
  db.exec(`CREATE TABLE IF NOT EXISTS pam_user_activity (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activity TEXT NOT NULL,
    detail TEXT NOT NULL,
    user_email TEXT NOT NULL,
    occurred_at TEXT NOT NULL,
    environment TEXT NOT NULL DEFAULT '',
    site_url_stub TEXT NOT NULL DEFAULT ''
  )`);
  const columns = db.prepare('PRAGMA table_info(pam_user_activity)').all() as unknown as { name: string }[];
  const names = new Set(columns.map((c) => String(c.name)));
  if (!names.has('environment')) {
    db.exec("ALTER TABLE pam_user_activity ADD COLUMN environment TEXT NOT NULL DEFAULT ''");
  }
  if (!names.has('site_url_stub')) {
    db.exec("ALTER TABLE pam_user_activity ADD COLUMN site_url_stub TEXT NOT NULL DEFAULT ''");
  }
}

// AB#ST-011, criterion 1 (NFR-AUD-03): a page visit (and every other user activity) is captured as one row of pam_user_activity:
// the activity, a short detail (the page path), the user and the time in UTC.
// AB#ST-025, criterion 6: one row per user activity (the activity, a short detail, the user and the time in UTC).
// AB#ST-005, criterion 1: the row also stores the Environment and Site URL Stub of the deployment.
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
    const context = userActivityContext();
    db.prepare(
      'INSERT INTO pam_user_activity (activity, detail, user_email, occurred_at, environment, site_url_stub) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      activity,
      detail.slice(0, 200),
      userEmail.slice(0, 254),
      now.toISOString(),
      context.environment,
      context.siteUrlStub
    );
  } finally {
    db.close();
  }
}

// AB#ST-007, criterion 1 (FR-HOME-07): one line of My PAM Activity. href opens the record the action belongs to.
export interface MyPamActivityRow {
  at: string;
  action: string;
  detail: string;
  href: string;
}

// AB#ST-007, criterion 1: the default number of lines shown on Home.
export const MY_PAM_ACTIVITY_LIMIT = 10;
