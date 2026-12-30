import { DatabaseSync } from 'node:sqlite';
import { smtpMailer } from './mailer';
import type { Mailer, OutgoingEmail } from './mailer';
import { ensureMpaIntakeSchema } from './mpaIntake';
import {
  OWNER_ASSIGNMENT_SOURCES,
  findGrantIdsByDocumentNumber,
  loadGrantOwnerAssignments,
  mailTargets,
  readMpaRoutingSettings,
  uniqueEmails,
} from './mpaRouting';
import type { MpaRoutingSettings } from './mpaRouting';
import { isActiveAssignment } from './mpaRouting/assignments';

// ST-023 (FR-MPA-14, PF-04, BR-MPA-50, N-06): the daily "Pending Action" and "Overdue" notification emails.
// The job runs once a day at 8:00 AM ET (TR-JOB-05, ST-052); see mpaDailyNotificationsCli.ts.

const ZONE = 'America/New_York';
const STATUS_NEEDS_ROUTING = 'Needs Routing';
const ACTION_NEEDS_ROUTING = 'Update Routing Information';
const ACTION_DECISION = 'Payment Approval Decision';
const UNAVAILABLE = 'Unavailable';
const PENDING_SUBJECT = 'Notification - Payment Request(s) Pending Action';
const OVERDUE_SUBJECT = 'Notification - Payment Request(s) Overdue';
const DAY_MS = 24 * 60 * 60 * 1000;
// AB#R-72, AC1: the same eight columns, in this order, in both emails.
const EMAIL_TABLE_HEADERS = [
  'Payment Request ID',
  'Request Status',
  'Document Number',
  'Grant Program (Acronym)',
  'Required Action',
  'Due Date',
  'Recipient Name',
  'Assigned GMO',
];

// AB#R-72, AC2: an empty value shows "Unavailable".
function orUnavailable(value: string | null | undefined): string {
  const v = (value ?? '').trim();
  return v === '' ? UNAVAILABLE : v;
}
// AB#PAM-14, criterion 5 (N-07): the dark horizontal rule of the Overdue email.
const DARK_RULE_STYLE = 'border: 0; border-top: 2px solid #000000; margin: 16px 0;';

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

// "12/16/2026 8:00 PM EST" style (N-06 Due Time).
// AB#PAM-11, criterion 2: the Due Time shows the date as well as the time.
const DUE_TIME_FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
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

// AB#PAM-11, criterion 3 (BR-MPA-50): Friday looks ahead to Monday (3 days), Saturday to Monday (2 days), otherwise the next weekday.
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
// AB#PAM-11, criterion 3: the window uses the Eastern offset in force on that day (GMT-4 in daylight saving time, GMT-5 otherwise).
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

// AB#R-72, AC2: an empty or unreadable due time shows "Unavailable" instead of "Invalid Date".
function formatDueTime(dueAt: string | null | undefined): string {
  const due = Date.parse(dueAt ?? '');
  if (Number.isNaN(due)) return UNAVAILABLE;
  return DUE_TIME_FORMAT.format(new Date(due)).replace(', ', ' ');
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
  // AB#PAM-11, criterion 2 (N-06): grant program and recipient name of the request's grants.
  grantProgram: string;
  recipient: string;
  // AB#PAM-14, criterion 3 (N-07): the assigned GMO email of the request's grant (empty when there is none).
  gmo: string;
}

// AB#ST-023 / BR-MPA-50: the overdue notice is sent once per request. The notice time is stored on the request.
function ensureOverdueNoticeColumn(db: DatabaseSync): void {
  const columns = db.prepare('PRAGMA table_info(PAM_WF_PAYMENT_REQUEST)').all() as unknown as { name: string }[];
  if (!columns.some((c) => c.name === 'OVERDUE_NOTIFIED_AT')) {
    db.exec('ALTER TABLE PAM_WF_PAYMENT_REQUEST ADD COLUMN OVERDUE_NOTIFIED_AT TEXT NULL');
  }
}

function tableExists(db: DatabaseSync, name: string): boolean {
  return !!db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
}

// AB#PAM-11, criterion 2 (N-06): grant program and recipient name of the grants that the request's document number belongs to.
// The document-number link is the one the Payment Requests Queue uses. Empty when the document number is not linked to a grant.
function grantDetails(db: DatabaseSync, documentNumber: string): { grantProgram: string; recipient: string } {
  const empty = { grantProgram: '', recipient: '' };
  if (documentNumber === '' || !tableExists(db, 'grant_record')) return empty;
  const sources = ['grant_document_budget', 'grant_ffr_report', 'grant_upstream_document', 'grant_pms_fco_line']
    .filter((t) => tableExists(db, t))
    .map((t) => `SELECT grant_id AS grantId FROM ${t} WHERE document_number = ?`);
  if (tableExists(db, 'GMPA_ALERT')) {
    sources.push(
      "SELECT g.id AS grantId FROM GMPA_ALERT a JOIN grant_record g ON g.fain = a.GRANT_FAIN WHERE a.SUBJECT_KIND IN ('SF425', 'DOCUMENT') AND a.SUBJECT_KEY = ?"
    );
  }
  if (sources.length === 0) return empty;
  const rows = db
    .prepare(
      `SELECT COALESCE(g.grant_program, '') AS grantProgram, COALESCE(g.recipient, '') AS recipient
       FROM grant_record g WHERE g.id IN (${sources.join(' UNION ')}) ORDER BY g.id`
    )
    .all(...sources.map(() => documentNumber)) as unknown as { grantProgram: string; recipient: string }[];
  const joinUnique = (values: string[]): string => [...new Set(values.map((v) => v.trim()).filter((v) => v !== ''))].join(', ');
  return {
    grantProgram: joinUnique(rows.map((r) => r.grantProgram)),
    recipient: joinUnique(rows.map((r) => r.recipient)),
  };
}

// AB#PAM-14, criterion 3 (N-07): the assigned GMO email of the request's grant: the primary GMO assignment of a grant with that
// document number that is active today (BR-MPA-10/11). Empty when there is none.
function assignedGmo(db: DatabaseSync, documentNumber: string, today: Date): string {
  if (documentNumber === '') return '';
  for (const grantId of findGrantIdsByDocumentNumber(db, documentNumber)) {
    const gmo = loadGrantOwnerAssignments(db, grantId).find(
      (a) =>
        a.primary === true &&
        OWNER_ASSIGNMENT_SOURCES.includes((a.source ?? '').trim()) &&
        a.role.split(',').map((r) => r.trim()).some((r) => r === 'GMO' || r === 'GMO Assignment') &&
        a.email.trim() !== '' &&
        isActiveAssignment({ active: true, startDate: a.startDate, endDate: a.endDate }, today)
    );
    if (gmo) return gmo.email.trim();
  }
  return '';
}

// BR-MPA-50: candidates are the Open and Needs Routing requests that have a request ID and a due time inside [fromIso, toIso).
// AB#PAM-11, criterion 1: the due-time range is filtered in SQL so only the requests of the two windows are read.
function loadCandidates(db: DatabaseSync, fromIso: string, toIso: string, today: Date): NotificationRow[] {
  const rows = db
    .prepare(
      `SELECT ID AS id, REQUEST_REF AS ref, COALESCE(STATUS, '') AS status, DUE_AT AS dueAt,
              ASSIGNED_EMAILS AS assigned, ROUTED_DOCUMENT_NUMBER AS documentNumber,
              OVERDUE_NOTIFIED_AT AS overdueNotifiedAt
       FROM PAM_WF_PAYMENT_REQUEST
       WHERE STATUS IN ('Open', 'Needs Routing') AND REQUEST_REF IS NOT NULL AND DUE_AT IS NOT NULL
         AND DUE_AT >= ? AND DUE_AT < ?
       ORDER BY ID`
    )
    .all(fromIso, toIso) as unknown as Omit<NotificationRow, 'grantProgram' | 'recipient' | 'gmo'>[];
  const details = new Map<string, { grantProgram: string; recipient: string; gmo: string }>();
  return rows.map((r) => {
    const doc = (r.documentNumber ?? '').trim();
    let d = details.get(doc);
    if (d === undefined) {
      d = { ...grantDetails(db, doc), gmo: assignedGmo(db, doc, today) };
      details.set(doc, d);
    }
    return { ...r, grantProgram: d.grantProgram, recipient: d.recipient, gmo: d.gmo };
  });
}

// AB#PAM-14, criterion 2 (BR-MPA-50): owners are split on ";" or ",". Used for the To list and for owner deduplication.
function parseOwnerList(stored: string | null | undefined): string[] {
  return uniqueEmails((stored ?? '').split(/[;,]/));
}

// BR-MPA-50: To = all owners of the listed requests (deduplicated); plus the dead-letter mailbox when any listed
// request is Needs Routing. Owners of a Needs Routing request are empty, so it reaches only the dead-letter mailbox.
export function notificationRecipients(rows: readonly NotificationRow[], settings: MpaRoutingSettings): string[] {
  const owners = uniqueEmails(rows.flatMap((r) => parseOwnerList(r.assigned)));
  const needsRouting = rows.some((r) => r.status === STATUS_NEEDS_ROUTING);
  // The dead-letter email must reach its mailbox, so the job is refused when that mailbox is not configured.
  if (needsRouting && settings.deadLetterMailbox === '') {
    throw new Error('MPA dead-letter mailbox is not configured.');
  }
  // AB#ST-026, criterion 1 (FR-MPA-16): owners and the dead-letter mailbox are both redirected to the test list in test mode.
  const addresses = uniqueEmails([...owners, ...(needsRouting ? [settings.deadLetterMailbox] : [])]);
  return addresses.length > 0 ? mailTargets(addresses, settings) : [];
}

// N-06: one email per window listing all its requests. Both emails share the same table (see EMAIL_TABLE_HEADERS).
// AB#R-72, AC3: all requests of a window are rows of one table in one email.
export function buildDailyNotificationEmail(
  kind: 'pending' | 'overdue',
  rows: readonly NotificationRow[],
  to: string[],
  settings: MpaRoutingSettings,
  tomorrowOrMonday: string
): OutgoingEmail {
  if (settings.noReplyAddress === '') throw new Error('MPA no-reply address is not configured.');
  const isPending = kind === 'pending';
  const items = rows.map((r) => ({
    // AB#R-72, AC2: an empty request ID shows "Unavailable" and is not linked.
    id: orUnavailable(r.ref),
    viewUrl: (r.ref ?? '').trim() === '' ? '' : `${settings.baseUrl}/payment-requests/${encodeURIComponent(r.ref.trim())}`,
    status: orUnavailable(r.status),
    // BR-MPA-50: Needs Routing -> "Update Routing Information"; otherwise "Payment Approval Decision".
    action: r.status === STATUS_NEEDS_ROUTING ? ACTION_NEEDS_ROUTING : ACTION_DECISION,
    due: formatDueTime(r.dueAt),
    // (AC2) the due time is shown as "Unavailable" when it cannot be read.
    // BR-MPA-50 / AB#R-72, AC2: a missing value shows "Unavailable".
    document: orUnavailable(r.documentNumber),
    grantProgram: orUnavailable(r.grantProgram),
    recipient: orUnavailable(r.recipient),
    // AB#PAM-14, criterion 3 (N-07): the assigned GMO email, one address (raw value kept for the mailto link).
    gmoEmail: (r.gmo ?? '').trim(),
    gmo: orUnavailable(r.gmo),
  }));
  // AB#PAM-14, criterion 4 (N-06): the Pending intro text, word for word from the Appian N-06 text.
  const pendingIntro = `The following Payment Requests are set to become overdue ${tomorrowOrMonday}. As a reminder, Payment Requests must be completed within three (3) business days from the day the request was received. You are assigned to one or more of the following Payment Requests. Please complete before expiration.`;
  // AB#PAM-11, criterion 2 (N-06) and AB#PAM-14, criterion 5 (N-07): the Overdue body, one sentence per paragraph.
  const overdueSentences = [
    'The following Payment Requests were pending decision, but are now overdue, as three (3) business days have elapsed since the requests were received.',
    'You are assigned to one or more of the following Payment Requests.',
    'Please review and follow up with the Requestor to resubmit if necessary.',
    'No further notifications will be sent regarding these requests.',
  ];
  const intro = isPending ? pendingIntro : overdueSentences.join(' ');
  const text = [
    'Hello,',
    '',
    intro,
    '',
    EMAIL_TABLE_HEADERS.join(' | '),
    ...items.map((i) =>
      [i.viewUrl === '' ? i.id : `${i.id} (${i.viewUrl})`, i.status, i.document, i.grantProgram, i.action, i.due, i.recipient, i.gmo].join(' | ')
    ),
    '',
    'Thank you,',
    'PAM Support Team',
  ].join('\n');
  const gmoCell = (i: (typeof items)[number]): string =>
    i.gmoEmail === '' ? escapeHtml(UNAVAILABLE) : `<a href="mailto:${escapeHtml(i.gmoEmail)}">${escapeHtml(i.gmoEmail)}</a>`;
  const tableRows = items.map(
    (i) =>
      `<tr><td>${i.viewUrl === '' ? escapeHtml(i.id) : `<a href="${escapeHtml(i.viewUrl)}">${escapeHtml(i.id)}</a>`}</td><td>${escapeHtml(i.status)}</td><td>${escapeHtml(i.document)}</td><td>${escapeHtml(i.grantProgram)}</td><td>${escapeHtml(i.action)}</td><td>${escapeHtml(i.due)}</td><td>${escapeHtml(i.recipient)}</td><td>${gmoCell(i)}</td></tr>`
  );
  const html = isPending
    ? [
        '<p>Hello,</p>',
        `<p>${escapeHtml(intro)}</p>`,
        '<table>',
        `<thead><tr>${EMAIL_TABLE_HEADERS.map((h) => `<th>${h}</th>`).join('')}</tr></thead>`,
        '<tbody>',
        ...tableRows,
        '</tbody>',
        '</table>',
        '<p>Thank you,<br>PAM Support Team</p>',
      ].join('')
    : // AB#PAM-14, criterion 5 (N-07): dark rules above "Hello," and below "PAM Support Team", bold key phrases, one paragraph per
      // sentence, and a bold table header with a rule under it.
      [
        `<hr style="${DARK_RULE_STYLE}">`,
        '<p>Hello,</p>',
        '<p>The following Payment Requests were pending decision, but are now <b>overdue, as three (3) business days have elapsed</b> since the requests were received.</p>',
        `<p>${escapeHtml(overdueSentences[1])}</p>`,
        '<p>Please review and <b>follow up with the Requestor to resubmit if necessary</b>.</p>',
        `<p>${escapeHtml(overdueSentences[3])}</p>`,
        `<table style="border-collapse: collapse;">`,
        `<thead><tr>${EMAIL_TABLE_HEADERS.map((h) => `<th style="font-weight: bold; text-align: left; border-bottom: 1px solid #000000;">${h}</th>`).join('')}</tr></thead>`,
        '<tbody>',
        ...tableRows,
        '</tbody>',
        '</table>',
        '<p>Thank you,<br>PAM Support Team</p>',
        `<hr style="${DARK_RULE_STYLE}">`,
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

// AB#PAM-14, criteria 1-2 (N-06, N-07, BR-MPA-50): sends one email for the window listing all its requests, to all their owners
// (deduplicated) plus the dead-letter mailbox when one is Needs Routing. Returns false when no email was sent (no recipients).
async function sendWindowEmail(
  kind: 'pending' | 'overdue',
  rows: readonly NotificationRow[],
  settings: MpaRoutingSettings,
  tomorrowOrMonday: string,
  mailer: Mailer
): Promise<boolean> {
  const to = notificationRecipients(rows, settings);
  if (to.length === 0) return false;
  await mailer(buildDailyNotificationEmail(kind, rows, to, settings, tomorrowOrMonday));
  return true;
}

// AB#ST-023 / BR-MPA-50: records the overdue notice on each request.
function markOverdueNotified(dbPath: string, ids: number[], atIso: string): void {
  if (ids.length === 0) return;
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

// AC1-AC4 (ST-023, FR-MPA-14, PF-04, BR-MPA-50, PAM-11 N-06): sends the Pending Action email for the next business day and the
// Overdue email for the previous business day (once per request), one email per window (AB#PAM-14, criterion 1). Nothing is sent
// for an empty window.
export async function sendDailyMpaNotifications(
  dbPath: string,
  env: Record<string, string | undefined> = process.env,
  mailer: Mailer = smtpMailer,
  now: Date = new Date()
): Promise<DailyMpaNotificationResult> {
  const settings = readMpaRoutingSettings(env);
  const today = etParts(now);
  const todayYmd = etDate(today);
  // AC3 (N-06): "Monday" when run on a Friday or Saturday, otherwise "Tomorrow".
  const tomorrowOrMonday = today.weekday === 5 || today.weekday === 6 ? 'Monday' : 'Tomorrow';
  const pendingWindow = dayWindow(nextBusinessDay(todayYmd));
  const overdueWindow = dayWindow(previousBusinessDay(todayYmd));
  // The SQL range covers both windows with a day of margin; the exact window is checked below.
  const fromIso = new Date(Math.min(pendingWindow.start, overdueWindow.start) - DAY_MS).toISOString();
  const toIso = new Date(Math.max(pendingWindow.end, overdueWindow.end) + DAY_MS).toISOString();

  const db = new DatabaseSync(dbPath);
  let candidates: NotificationRow[];
  try {
    ensureMpaIntakeSchema(db);
    ensureOverdueNoticeColumn(db);
    candidates = loadCandidates(db, fromIso, toIso, now);
  } finally {
    db.close();
  }

  const pending = candidates.filter((r) => inWindow(r.dueAt, pendingWindow));
  // BR-MPA-50 / AB#PAM-11, criterion 4: overdue requests are notified once only.
  const overdue = candidates.filter((r) => inWindow(r.dueAt, overdueWindow) && r.overdueNotifiedAt === null);

  let pendingSent = 0;
  if (pending.length > 0 && (await sendWindowEmail('pending', pending, settings, tomorrowOrMonday, mailer))) {
    pendingSent = pending.length;
  }

  let overdueSent = 0;
  if (overdue.length > 0 && (await sendWindowEmail('overdue', overdue, settings, tomorrowOrMonday, mailer))) {
    // AB#PAM-11, criterion 4: the listed requests are recorded as notified right after the overdue email was sent, so a
    // later run never sends the same overdue request again.
    markOverdueNotified(dbPath, overdue.map((r) => r.id), now.toISOString());
    overdueSent = overdue.length;
  }

  return { pending: pendingSent, overdue: overdueSent };
}
