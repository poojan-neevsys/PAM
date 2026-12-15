import { DatabaseSync } from 'node:sqlite';
import { ContactStore, EVENT_TYPE_SENT_EMAIL } from './contactStore';
import { ensureMpaIntakeSchema } from './mpaIntake';

// AB#ST-025, criterion 6 (FR-MGT-05): every export is recorded as a user activity event in pam_user_activity.
// The table is created on first use, like pam_login_event (see signIn.ts).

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

// True only when the display name is verified to belong to this email: every sent-email row that carries the name has this
// sender email, and there is at least one. pam_email_sent is the only history table that stores both a name and an email.
// AB#ST-007, criterion 1: a name shared by two users, or a name with no email history, is never attributed to a user.
function nameBelongsToEmail(db: DatabaseSync, name: string, email: string): boolean {
  if (name === '' || email === '') return false;
  const owners = db
    .prepare(
      `SELECT DISTINCT LOWER(TRIM(sender_email)) AS email FROM pam_email_sent
       WHERE LOWER(TRIM(sender_name)) = ? AND TRIM(sender_email) <> ''`
    )
    .all(name) as unknown as { email: string }[];
  return owners.length === 1 && owners[0].email === email;
}

// AB#ST-007, criterion 1 (FR-HOME-07): the signed-in user's own recent PAM actions, newest first, read from the history tables.
// - Emails sent (pam_email_sent, by sender email, a stable identity).
// - Payment request decisions (PAM_WF_PAYMENT_REQUEST, DECISION_USER holds the display name). Only for FEATURE_MPA members
//   (includePaymentDecisions, PERM-01), and only for requests assigned to the user's email (the same check as the decision pages).
// - Record events the user made (event_log, user_name holds the display name), only when the name is verified for this email
//   (see nameBelongsToEmail). Sent Email events are left out because the emails above already list them.
// Each line links to its record. Every value is a bound parameter.
// Assumption: a user with no sent-email history does not get event-log lines, because their name cannot be verified.
export function readMyPamActivity(
  dbPath: string,
  user: { name: string; email: string },
  limit: number = MY_PAM_ACTIVITY_LIMIT,
  includePaymentDecisions = false
): MyPamActivityRow[] {
  const email = user.email.trim().toLowerCase();
  const name = user.name.trim().toLowerCase();
  if (email === '') return [];
  const max = Math.min(Math.max(1, Math.floor(limit)), 50);
  // Opening the store creates the email and event log tables when they are missing. The payment requests the user is
  // assigned to are read through the same owner check as the Approve, Reject and Cancel pages.
  const store = new ContactStore(dbPath);
  let ownRequests: Set<string> = new Set();
  try {
    if (includePaymentDecisions) {
      ownRequests = new Set(store.listPaymentRequestQueue(user.email).map((r) => r.requestNumber));
    }
  } finally {
    store.close();
  }
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    const rows: MyPamActivityRow[] = [];

    const sent = db
      .prepare(
        `SELECT grant_id AS grantId, payment_request_ref AS ref, recipient, subject, sent_at AS at
         FROM pam_email_sent WHERE LOWER(TRIM(sender_email)) = ? ORDER BY id DESC LIMIT ?`
      )
      .all(email, max) as unknown as { grantId: number | null; ref: string; recipient: string; subject: string; at: string }[];
    for (const s of sent) {
      const href = s.grantId !== null && s.grantId !== undefined
        ? `/grants/${Number(s.grantId)}`
        : s.ref !== '' ? `/payment-requests/${s.ref}` : s.recipient !== '' ? `/recipient-detail?name=${encodeURIComponent(s.recipient)}` : '';
      if (href === '') continue;
      rows.push({ at: s.at, action: 'Sent Email', detail: s.subject, href });
    }

    // AB#ST-007, criterion 1 / PERM-01: payment decisions are read only for FEATURE_MPA members, and only on requests assigned to the user.
    if (includePaymentDecisions && name !== '' && ownRequests.size > 0) {
      const decisions = db
        .prepare(
          `SELECT REQUEST_REF AS ref, COALESCE(STATUS, '') AS status, COALESCE(DECISION_AT, '') AS at
           FROM PAM_WF_PAYMENT_REQUEST
           WHERE DECISION_USER <> '' AND LOWER(TRIM(DECISION_USER)) = ? AND DECISION_AT <> ''
           ORDER BY DECISION_AT DESC, ID DESC LIMIT 500`
        )
        .all(name) as unknown as { ref: string; status: string; at: string }[];
      for (const d of decisions) {
        if (!/^PA-\d{8}-\d{8}$/.test(d.ref) || !ownRequests.has(d.ref)) continue;
        rows.push({ at: d.at, action: 'Payment Decision', detail: `${d.ref}: ${d.status}`, href: `/payment-requests/${d.ref}` });
      }
    }

    // AB#ST-007, criterion 1: event rows are the user's only when the display name is verified for this email.
    if (nameBelongsToEmail(db, name, email)) {
      const events = db
        .prepare(
          `SELECT record_type AS recordType, record_id AS recordId, event_type AS eventType, created_at AS at
           FROM event_log
           WHERE LOWER(TRIM(user_name)) = ? AND event_type_id <> ? AND record_type IN ('grant', 'recipient')
           ORDER BY id DESC LIMIT ?`
        )
        .all(name, EVENT_TYPE_SENT_EMAIL, max) as unknown as { recordType: string; recordId: string; eventType: string; at: string }[];
      for (const ev of events) {
        const grant = /^(?:g-)?(\d+)$/.exec(ev.recordId);
        if (ev.recordType === 'grant' && grant) {
          rows.push({ at: ev.at, action: ev.eventType, detail: `Grant ${grant[1]}`, href: `/grants/${Number(grant[1])}` });
        } else if (ev.recordType === 'recipient' && ev.recordId.trim() !== '') {
          rows.push({
            at: ev.at,
            action: ev.eventType,
            detail: ev.recordId,
            href: `/recipient-detail?name=${encodeURIComponent(ev.recordId)}`,
          });
        }
      }
    }

    // Newest first; a value that is not a date sorts last.
    const time = (at: string): number => {
      const t = Date.parse(at);
      return Number.isNaN(t) ? 0 : t;
    };
    return rows.sort((a, b) => time(b.at) - time(a.at)).slice(0, max);
  } finally {
    db.close();
  }
}
