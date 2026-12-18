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
const DAY_MS = 24 * 60 * 60 * 1000;
const EMAIL_TABLE_HEADERS = [
  'Payment Request ID',
  'Request Status',
  'Required Action',
  'Due Time',
  'Document Number',
  'Grant Program',
  'Recipient Name',
  'Assigned GMO',
];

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

function formatDueTime(dueAt: string): string {
  return DUE_TIME_FORMAT.format(new Date(dueAt)).replace(', ', ' ');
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

// BR-MPA-50: candidates are the Open and Needs Routing requests that have a request ID and a due time inside [fromIso, toIso).
// AB#PAM-11, criterion 1: the due-time range is filtered in SQL so only the requests of the two windows are read.
function loadCandidates(db: DatabaseSync, fromIso: string, toIso: string): NotificationRow[] {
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
    .all(fromIso, toIso) as unknown as Omit<NotificationRow, 'grantProgram' | 'recipient'>[];
  const details = new Map<string, { grantProgram: string; recipient: string }>();
  return rows.map((r) => {
    const doc = (r.documentNumber ?? '').trim();
    let d = details.get(doc);
    if (d === undefined) {
      d = grantDetails(db, doc);
      details.set(doc, d);
    }
    return { ...r, grantProgram: d.grantProgram, recipient: d.recipient };
  });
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

// AB#PAM-11, criterion 1 (BR-MPA-50): the addresses one request is sent to: its assigned owners, plus the dead-letter mailbox
// when it is Needs Routing. Throws when a Needs Routing request has no dead-letter mailbox configured.
// AB#PAM-11, criterion 1: owners may be stored separated by ";" or ","; both are split here so each owner gets their own email.
function parseOwnerList(stored: string | null | undefined): string[] {
  return uniqueEmails((stored ?? '').split(/[;,]/));
}

function requestRecipients(r: NotificationRow, settings: MpaRoutingSettings): string[] {
  const needsRouting = r.status === STATUS_NEEDS_ROUTING;
  if (needsRouting && settings.deadLetterMailbox === '') {
    throw new Error('MPA dead-letter mailbox is not configured.');
  }
  return uniqueEmails([...parseOwnerList(r.assigned), ...(needsRouting ? [settings.deadLetterMailbox] : [])]);
}

export interface OwnerNotificationGroup {
  owner: string;
  rows: NotificationRow[];
}

// AB#PAM-11, criterion 1 (N-06): one group per owner (case-insensitive, first-seen order) holding only that owner's requests.
export function groupRowsByOwner(rows: readonly NotificationRow[], settings: MpaRoutingSettings): OwnerNotificationGroup[] {
  const groups = new Map<string, OwnerNotificationGroup>();
  for (const r of rows) {
    for (const owner of requestRecipients(r, settings)) {
      const key = owner.toLowerCase();
      const group = groups.get(key) ?? { owner, rows: [] };
      group.rows.push(r);
      groups.set(key, group);
    }
  }
  return [...groups.values()];
}

// N-06: one email per owner listing that owner's requests. Pending shows Due Time, Overdue shows Document Number.
// The table has the same columns in both emails (Payment Request ID, Request Status, Required Action, Due Time, Document Number,
// Grant Program, Recipient Name, Assigned GMO).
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
    id: r.ref,
    viewUrl: `${settings.baseUrl}/payment-requests/${encodeURIComponent(r.ref)}`,
    status: r.status,
    // BR-MPA-50: Needs Routing -> "Update Routing Information"; otherwise "Payment Approval Decision".
    action: r.status === STATUS_NEEDS_ROUTING ? ACTION_NEEDS_ROUTING : ACTION_DECISION,
    due: formatDueTime(r.dueAt),
    // BR-MPA-50: a missing document number shows "Unavailable".
    document: (r.documentNumber ?? '').trim() || UNAVAILABLE,
    grantProgram: (r.grantProgram ?? '').trim(),
    recipient: (r.recipient ?? '').trim(),
    gmos: parseOwnerList(r.assigned),
  }));
  // AB#PAM-11, criterion 2 (N-06): the Overdue body, including the statement that no further notifications follow.
  const intro = isPending
    ? `The following Payment Requests are due within one (1) business day, ${tomorrowOrMonday === 'Monday' ? 'by Monday' : 'by tomorrow'}. As a reminder, Payment Requests must be completed within three (3) business days from the day the request was received. You are assigned to one or more of the following Payment Requests. Please complete before expiration.`
    : 'The following Payment Requests were pending decision, but are now overdue, as three (3) business days have elapsed since the requests were received. You are assigned to one or more of the following Payment Requests. Please review and follow up with the Requestor to resubmit if necessary. No further notifications will be sent regarding these requests.';
  const text = [
    'Hello,',
    '',
    intro,
    '',
    EMAIL_TABLE_HEADERS.join(' | '),
    ...items.map((i) =>
      [`${i.id} (${i.viewUrl})`, i.status, i.action, i.due, i.document, i.grantProgram, i.recipient, i.gmos.join(', ')].join(' | ')
    ),
    '',
    'Thank you,',
    'PAM Support Team',
  ].join('\n');
  const html = [
    '<p>Hello,</p>',
    `<p>${escapeHtml(intro)}</p>`,
    '<table>',
    `<thead><tr>${EMAIL_TABLE_HEADERS.map((h) => `<th>${h}</th>`).join('')}</tr></thead>`,
    '<tbody>',
    ...items.map(
      (i) =>
        `<tr><td><a href="${escapeHtml(i.viewUrl)}">${escapeHtml(i.id)}</a></td><td>${escapeHtml(i.status)}</td><td>${escapeHtml(i.action)}</td><td>${escapeHtml(i.due)}</td><td>${escapeHtml(i.document)}</td><td>${escapeHtml(i.grantProgram)}</td><td>${escapeHtml(i.recipient)}</td><td>${i.gmos.map((g) => `<a href="mailto:${escapeHtml(g)}">${escapeHtml(g)}</a>`).join(', ')}</td></tr>`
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

// AB#PAM-11, criterion 1 (N-06): sends one email per owner, each listing only that owner's requests. Returns false when no
// email was sent (no owners). In test mode each email goes only to the test recipients (mailTargets).
// onOwnerSent runs right after each owner's email is sent, with that owner's requests.
async function sendPerOwner(
  kind: 'pending' | 'overdue',
  rows: readonly NotificationRow[],
  settings: MpaRoutingSettings,
  tomorrowOrMonday: string,
  mailer: Mailer,
  onOwnerSent: (ownerRows: readonly NotificationRow[]) => void = () => {}
): Promise<boolean> {
  const groups = groupRowsByOwner(rows, settings);
  for (const g of groups) {
    const to = mailTargets([g.owner], settings);
    await mailer(buildDailyNotificationEmail(kind, g.rows, to, settings, tomorrowOrMonday));
    onOwnerSent(g.rows);
  }
  return groups.length > 0;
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
// Overdue email for the previous business day (once per request), one email per owner. Nothing is sent for an empty group.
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
    candidates = loadCandidates(db, fromIso, toIso);
  } finally {
    db.close();
  }

  const pending = candidates.filter((r) => inWindow(r.dueAt, pendingWindow));
  // BR-MPA-50 / AB#PAM-11, criterion 4: overdue requests are notified once only.
  const overdue = candidates.filter((r) => inWindow(r.dueAt, overdueWindow) && r.overdueNotifiedAt === null);

  let pendingSent = 0;
  if (pending.length > 0 && (await sendPerOwner('pending', pending, settings, tomorrowOrMonday, mailer))) {
    pendingSent = pending.length;
  }

  let overdueSent = 0;
  if (overdue.length > 0) {
    // AB#PAM-11, criterion 4: each owner's requests are recorded as notified right after that owner's email was sent,
    // so a later failure in the run never makes an earlier owner receive the same overdue request again.
    const atIso = now.toISOString();
    const sent = await sendPerOwner('overdue', overdue, settings, tomorrowOrMonday, mailer, (ownerRows) =>
      markOverdueNotified(dbPath, ownerRows.map((r) => r.id), atIso)
    );
    if (sent) overdueSent = overdue.length;
  }

  return { pending: pendingSent, overdue: overdueSent };
}
