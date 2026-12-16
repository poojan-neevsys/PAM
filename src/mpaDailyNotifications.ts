import { DatabaseSync } from 'node:sqlite';
import { smtpMailer } from './mailer';
import type { Mailer, OutgoingEmail } from './mailer';
import { ensureMpaIntakeSchema } from './mpaIntake';
import { mailTargets, parseAssignedEmails, readMpaRoutingSettings, uniqueEmails } from './mpaRouting';
import type { MpaRoutingSettings } from './mpaRouting';

// ST-023 (FR-MPA-14, PF-04, BR-MPA-50, N-06): the daily "Pending Action" and "Overdue" notification emails.
// The job runs once a day at 8:00 AM ET (TR-JOB-05, ST-052); see mpaDailyNotificationsCli.ts.

const ZONE = 'America/New_York';
const STATUS_NEEDS_ROUTING = 'Needs Routing';
const ACTION_NEEDS_ROUTING = 'Update Routing Information';
const ACTION_DECISION = 'Payment Approval Decision';
const UNAVAILABLE = 'Unavailable';
const PENDING_SUBJECT = 'Notification - Payment Request(s) Pending Action';
const OVERDUE_SUBJECT = 'Notification - Payment Request(s) Overdue';

const ET_FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
  weekday: 'short',
});

// "9:25 AM EST" style (BR-MPA-50 / N-06 Due Time).
const DUE_TIME_FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONE,
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
});

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

interface EtParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  // 0 = Sunday ... 6 = Saturday.
  weekday: number;
}

// Wall-clock parts of an instant in Eastern time.
function etParts(instant: Date): EtParts {
  const map: Record<string, string> = {};
  for (const p of ET_FORMAT.formatToParts(instant)) map[p.type] = p.value;
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    // Some engines print midnight as "24" with hour12 false; % 24 maps it back to 0.
    hour: Number(map.hour) % 24,
    minute: Number(map.minute),
    second: Number(map.second),
    weekday: WEEKDAYS[map.weekday] ?? 0,
  };
}

// Calendar date (YYYY-MM-DD) of the Eastern wall clock at the instant.
function etDate(p: EtParts): string {
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

// Calendar arithmetic on YYYY-MM-DD (independent of the server time zone).
function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function weekdayOf(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

// BR-MPA-50: business days are Monday to Friday (same rule as addBusinessDays in mpaRouting.ts).
const isBusinessDay = (ymd: string): boolean => {
  const w = weekdayOf(ymd);
  return w !== 0 && w !== 6;
};

// BR-MPA-50: Friday and Saturday runs look at Monday; otherwise the next weekday.
export function nextBusinessDay(ymd: string): string {
  let d = addDays(ymd, 1);
  while (!isBusinessDay(d)) d = addDays(d, 1);
  return d;
}

// BR-MPA-50: Monday runs look back to Friday; otherwise the previous weekday.
export function previousBusinessDay(ymd: string): string {
  let d = addDays(ymd, -1);
  while (!isBusinessDay(d)) d = addDays(d, -1);
  return d;
}

// Instant (ms) of the given Eastern wall-clock time on the given calendar date. Corrects for the zone offset (DST aware).
function etWallClock(ymd: string, hour: number, minute: number): number {
  const [y, m, d] = ymd.split('-').map(Number);
  const target = Date.UTC(y, m - 1, d, hour, minute);
  let instant = target;
  for (let i = 0; i < 2; i++) {
    const p = etParts(new Date(instant));
    const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    instant += target - wall;
  }
  return instant;
}

// BR-MPA-50: the window from the start to the end of one Eastern calendar day (end exclusive).
export function dayWindow(ymd: string): { start: number; end: number } {
  return { start: etWallClock(ymd, 0, 0), end: etWallClock(addDays(ymd, 1), 0, 0) };
}

// AB#ST-052, criterion 1 (TR-JOB-05, BR-MPA-50): the daily run time is fixed at 8:00 AM Eastern time.
export interface ReminderTime {
  hour: number;
  minute: number;
}

export const DEFAULT_REMINDER_TIME = '08:00';

// AB#ST-052, criterion 1: the recurring schedule is fixed at 8:00 AM ET. PAM_MPA_REMINDER_TIME may be left unset or set
// to 08:00; any other value is refused (throws) so the job can never run at another time.
export function readReminderTime(env: Record<string, string | undefined> = process.env): ReminderTime {
  const raw = (env.PAM_MPA_REMINDER_TIME ?? '').trim() || DEFAULT_REMINDER_TIME;
  if (raw !== DEFAULT_REMINDER_TIME) throw new Error('MPA reminder time must be 08:00 (Eastern time).');
  return { hour: 8, minute: 0 };
}

// AB#ST-018 / AB#ST-023, criterion 1 (BR-MPA-50, FR-MPA-14): the next instant (ms) at which the daily run is due.
// An instant exactly equal to `now` is due now (today's 8:00 AM ET run is not skipped).
export function nextReminderInstant(now: Date, time: ReminderTime): number {
  const today = etDate(etParts(now));
  const todayAt = etWallClock(today, time.hour, time.minute);
  return todayAt >= now.getTime() ? todayAt : etWallClock(addDays(today, 1), time.hour, time.minute);
}

function inWindow(dueAt: string, window: { start: number; end: number }): boolean {
  const due = Date.parse(dueAt);
  return !Number.isNaN(due) && due >= window.start && due < window.end;
}

function formatDueTime(dueAt: string): string {
  return DUE_TIME_FORMAT.format(new Date(dueAt));
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export interface NotificationRow {
  id: number;
  ref: string;
  status: string;
  dueAt: string;
  assigned: string | null;
  documentNumber: string | null;
  overdueNotifiedAt: string | null;
}

// AB#ST-023 / BR-MPA-50: the overdue notice is sent once per request. The notice time is stored on the request.
function ensureOverdueNoticeColumn(db: DatabaseSync): void {
  const columns = db.prepare('PRAGMA table_info(PAM_WF_PAYMENT_REQUEST)').all() as unknown as { name: string }[];
  if (!columns.some((c) => c.name === 'OVERDUE_NOTIFIED_AT')) {
    db.exec('ALTER TABLE PAM_WF_PAYMENT_REQUEST ADD COLUMN OVERDUE_NOTIFIED_AT TEXT NULL');
  }
}

// BR-MPA-50: candidates are the Open and Needs Routing requests that have a request ID and a due time.
function loadCandidates(db: DatabaseSync): NotificationRow[] {
  return db
    .prepare(
      `SELECT ID AS id, REQUEST_REF AS ref, COALESCE(STATUS, '') AS status, DUE_AT AS dueAt,
              ASSIGNED_EMAILS AS assigned, ROUTED_DOCUMENT_NUMBER AS documentNumber,
              OVERDUE_NOTIFIED_AT AS overdueNotifiedAt
       FROM PAM_WF_PAYMENT_REQUEST
       WHERE STATUS IN ('Open', 'Needs Routing') AND REQUEST_REF IS NOT NULL AND DUE_AT IS NOT NULL
       ORDER BY ID`
    )
    .all() as unknown as NotificationRow[];
}

// BR-MPA-50: To = all owners of the listed requests (deduplicated); plus the dead-letter mailbox when any listed
// request is Needs Routing. Owners of a Needs Routing request are empty, so it reaches only the dead-letter mailbox.
export function notificationRecipients(rows: readonly NotificationRow[], settings: MpaRoutingSettings): string[] {
  const owners = uniqueEmails(rows.flatMap((r) => parseAssignedEmails(r.assigned)));
  const needsRouting = rows.some((r) => r.status === STATUS_NEEDS_ROUTING);
  // The dead-letter email must reach its mailbox, so the job is refused when that mailbox is not configured.
  if (needsRouting && settings.deadLetterMailbox === '') {
    throw new Error('MPA dead-letter mailbox is not configured.');
  }
  // AB#ST-026, criterion 1 (FR-MPA-16): owners and the dead-letter mailbox are both redirected to the test list in test mode.
  const addresses = uniqueEmails([...owners, ...(needsRouting ? [settings.deadLetterMailbox] : [])]);
  return addresses.length > 0 ? mailTargets(addresses, settings) : [];
}

// N-06: one email per window listing every matching request. Pending shows Due Time, Overdue shows Document Number.
export function buildDailyNotificationEmail(
  kind: 'pending' | 'overdue',
  rows: readonly NotificationRow[],
  to: string[],
  settings: MpaRoutingSettings,
  tomorrowOrMonday: string
): OutgoingEmail {
  if (settings.noReplyAddress === '') throw new Error('MPA no-reply address is not configured.');
  const isPending = kind === 'pending';
  const lastHeader = isPending ? 'Due Time' : 'Document Number';
  const items = rows.map((r) => ({
    id: r.ref,
    viewUrl: `${settings.baseUrl}/payment-requests/${encodeURIComponent(r.ref)}`,
    status: r.status,
    // BR-MPA-50: Needs Routing -> "Update Routing Information"; otherwise "Payment Approval Decision".
    action: r.status === STATUS_NEEDS_ROUTING ? ACTION_NEEDS_ROUTING : ACTION_DECISION,
    // BR-MPA-50: a missing document number shows "Unavailable".
    last: isPending ? formatDueTime(r.dueAt) : ((r.documentNumber ?? '').trim() || UNAVAILABLE),
  }));
  const intro = isPending
    ? `The following Payment Requests are set to become overdue ${tomorrowOrMonday}. As a reminder, Payment Requests must be completed within three (3) business days from the day the request was received. You are assigned to one or more of the following Payment Requests. Please complete before expiration.`
    : // AB#ST-024, criterion 1 (N-07): the Overdue body, including the statement that no further notifications follow.
      'The following Payment Requests were pending decision, but are now overdue, as three (3) business days have elapsed since the requests were received. You are assigned to one or more of the following Payment Requests. Please review and follow up with the Requestor to resubmit if necessary. No further notifications will be sent regarding these requests.';
  const text = [
    'Hello,',
    '',
    intro,
    '',
    `Payment Request ID | Request Status | Required Action | ${lastHeader}`,
    ...items.map((i) => `${i.id} (${i.viewUrl}) | ${i.status} | ${i.action} | ${i.last}`),
    '',
    'Thank you,',
    'PAM Support Team',
  ].join('\n');
  const html = [
    '<p>Hello,</p>',
    `<p>${escapeHtml(intro)}</p>`,
    '<table>',
    `<thead><tr><th>Payment Request ID</th><th>Request Status</th><th>Required Action</th><th>${lastHeader}</th></tr></thead>`,
    '<tbody>',
    ...items.map(
      (i) =>
        `<tr><td><a href="${escapeHtml(i.viewUrl)}">${escapeHtml(i.id)}</a></td><td>${escapeHtml(i.status)}</td><td>${escapeHtml(i.action)}</td><td>${escapeHtml(i.last)}</td></tr>`
    ),
    '</tbody>',
    '</table>',
    '<p>Thank you,<br>PAM Support Team</p>',
  ].join('');
  return {
    from: { name: 'No Reply', email: settings.noReplyAddress },
    to,
    cc: [],
    bcc: [],
    subject: isPending ? PENDING_SUBJECT : OVERDUE_SUBJECT,
    text,
    html,
    attachments: [],
    // AB#ST-060, criterion 1: MPA email (test mode from pam.mpa.testMode).
    emailType: 'mpa',
    // AB#FIX-03, criterion 3 (N-06, N-07): a system email, sent from the no-reply address.
    systemSender: true,
  };
}

function markOverdueNotified(dbPath: string, ids: number[], atIso: string): void {
  const db = new DatabaseSync(dbPath);
  try {
    const update = db.prepare(
      'UPDATE PAM_WF_PAYMENT_REQUEST SET OVERDUE_NOTIFIED_AT = ? WHERE ID = ? AND OVERDUE_NOTIFIED_AT IS NULL'
    );
    for (const id of ids) update.run(atIso, id);
  } finally {
    db.close();
  }
}

export interface DailyMpaNotificationResult {
  // Number of requests listed in the Pending Action email (0 when no email was sent).
  pending: number;
  // Number of requests listed in the Overdue email (0 when no email was sent).
  overdue: number;
}

// AC1-AC4 (ST-023, FR-MPA-14, PF-04, BR-MPA-50): sends the Pending Action email for the next business day and the
// Overdue email for the previous business day (once per request). Nothing is sent when no request qualifies.
export async function sendDailyMpaNotifications(
  dbPath: string,
  env: Record<string, string | undefined> = process.env,
  mailer: Mailer = smtpMailer,
  now: Date = new Date()
): Promise<DailyMpaNotificationResult> {
  const settings = readMpaRoutingSettings(env);
  const today = etParts(now);
  const todayYmd = etDate(today);
  // AC1 (N-06): "Monday" when run on a Friday or Saturday, otherwise "Tomorrow".
  const tomorrowOrMonday = today.weekday === 5 || today.weekday === 6 ? 'Monday' : 'Tomorrow';
  const pendingWindow = dayWindow(nextBusinessDay(todayYmd));
  const overdueWindow = dayWindow(previousBusinessDay(todayYmd));

  const db = new DatabaseSync(dbPath);
  let candidates: NotificationRow[];
  try {
    ensureMpaIntakeSchema(db);
    ensureOverdueNoticeColumn(db);
    candidates = loadCandidates(db);
  } finally {
    db.close();
  }

  const pending = candidates.filter((r) => inWindow(r.dueAt, pendingWindow));
  // BR-MPA-50: overdue requests are notified once only.
  const overdue = candidates.filter((r) => inWindow(r.dueAt, overdueWindow) && r.overdueNotifiedAt === null);

  let pendingSent = 0;
  if (pending.length > 0) {
    const to = notificationRecipients(pending, settings);
    if (to.length > 0) {
      await mailer(buildDailyNotificationEmail('pending', pending, to, settings, tomorrowOrMonday));
      pendingSent = pending.length;
    }
  }

  let overdueSent = 0;
  if (overdue.length > 0) {
    const to = notificationRecipients(overdue, settings);
    if (to.length > 0) {
      await mailer(buildDailyNotificationEmail('overdue', overdue, to, settings, tomorrowOrMonday));
      // The notice is recorded only after the email was sent, so a failed send is retried on the next run.
      markOverdueNotified(dbPath, overdue.map((r) => r.id), now.toISOString());
      overdueSent = overdue.length;
    }
  }

  return { pending: pendingSent, overdue: overdueSent };
}
