
// AB#PAM settings, criterion 1-3 (10-mpa-settings.md:63-65; D-003): pam.mpa.dueHourET = 20, pam.mpa.businessDaysToDue = 3,
// pam.mpa.excludeHolidays = off. They are read from PAM_MPA_DUE_HOUR_ET, PAM_MPA_BUSINESS_DAYS_TO_DUE and
// PAM_MPA_EXCLUDE_HOLIDAYS (read here). A missing or invalid value gives the default.
export const DEFAULT_DUE_HOUR_ET = 20;
export const DEFAULT_BUSINESS_DAYS_TO_DUE = 3;
type DueEnv = Record<string, string | undefined>;

export function readDueHourEt(env: DueEnv = process.env): number {
  const v = (env.PAM_MPA_DUE_HOUR_ET ?? '').trim();
  return /^\d{1,2}$/.test(v) && Number(v) <= 23 ? Number(v) : DEFAULT_DUE_HOUR_ET;
}

export function readBusinessDaysToDue(env: DueEnv = process.env): number {
  const v = (env.PAM_MPA_BUSINESS_DAYS_TO_DUE ?? '').trim();
  return /^\d{1,2}$/.test(v) && Number(v) > 0 ? Number(v) : DEFAULT_BUSINESS_DAYS_TO_DUE;
}

// The holiday setting is built but off (D-003). No holiday calendar is defined, so the business days stay Monday to Friday.
export function readExcludeHolidays(env: DueEnv = process.env): boolean {
  return (env.PAM_MPA_EXCLUDE_HOLIDAYS ?? '').trim() === 'true';
}

// ST-008 (PF-02 / N-01): "A decision is due within three (3) business days." Business days are Monday to Friday;
// no holiday calendar is defined in this repository, so holidays are not skipped.
// AB#ST-044, criterion 2: the calendar days are the US Eastern dates of the start instant, so weekdays are evaluated on
// the Eastern calendar. The returned instant keeps the Eastern wall-clock time of the start.
export function addBusinessDays(start: Date, days: number): Date {
  const w = etWallClock(start);
  let day = Date.UTC(w.year, w.month - 1, w.day);
  let left = days;
  while (left > 0) {
    day += DAY_MS;
    const weekday = new Date(day).getUTCDay();
    if (weekday !== 0 && weekday !== 6) left -= 1;
  }
  const target = new Date(day);
  const atHour = etWallClockToInstant(target.getUTCFullYear(), target.getUTCMonth() + 1, target.getUTCDate(), w.hour);
  return new Date(atHour.getTime() + (w.minute * 60 + w.second) * 1000);
}

// AB#ST-006, criteria 1-4 (FR-MPA-01, BR-MPA-01, BR-MPA-02): the due time of a request is 8:00 PM ET. Received before
// 8:00 PM ET: 3rd business day after the received date. Received at or after 8:00 PM ET: 4th business day. Business days
// are Monday to Friday. Federal holidays are not excluded (open decision D-003: not decided here, a question for the BA).
// The decision is made on the Eastern wall clock, not on the server (GMT) hour.
const DUE_TIME_ZONE = 'America/New_York';

const DAY_MS = 86400000;

const etClockFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: DUE_TIME_ZONE,
  hour12: false,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

// The Eastern wall clock of an instant.
function etWallClock(instant: Date): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
  const parts: Record<string, string> = {};
  for (const p of etClockFormatter.formatToParts(instant)) parts[p.type] = p.value;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    // Some engines report midnight as "24" with hour12: false; 0-23 is wanted.
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

// Offset of Eastern time from UTC at an instant, in milliseconds (negative west of Greenwich).
function etOffsetMs(instant: Date): number {
  const w = etWallClock(instant);
  const wallAsUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return wallAsUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

// The instant of an Eastern wall-clock time (date and hour, on the hour).
function etWallClockToInstant(year: number, month: number, day: number, hour: number): Date {
  const asUtc = Date.UTC(year, month - 1, day, hour);
  // Two passes settle the offset, including when the guess lands on the other side of a DST change.
  const first = asUtc - etOffsetMs(new Date(asUtc));
  return new Date(asUtc - etOffsetMs(new Date(first)));
}

// AB#ST-006, criteria 3-4: the calendar date (YYYY-MM-DD) of an instant in Eastern Time.
export function etDateString(instant: Date): string {
  const w = etWallClock(instant);
  return `${String(w.year).padStart(4, '0')}-${String(w.month).padStart(2, '0')}-${String(w.day).padStart(2, '0')}`;
}

// AB#ST-006, criteria 1-4: the due time (8:00 PM ET) of a request received at receivedAt.
// Examples: Thu 11/19 5:00 PM ET -> Tue 11/24 8:00 PM ET; Thu 11/19 9:00 PM ET -> Wed 11/25 8:00 PM ET.
export function calculateDueTime(receivedAt: Date, env: DueEnv = process.env): Date {
  const dueHour = readDueHourEt(env);
  const received = etWallClock(receivedAt);
  // AC1 (before the due hour, 8:00 PM ET by default): N business days. AC2 (at or after it): N + 1 business days.
  const businessDays = received.hour >= dueHour ? readBusinessDaysToDue(env) + 1 : readBusinessDaysToDue(env);
  // Business days are counted on the Eastern calendar date of receipt (UTC arithmetic on a date-only value).
  let day = Date.UTC(received.year, received.month - 1, received.day);
  let left = businessDays;
  while (left > 0) {
    day += DAY_MS;
    const weekday = new Date(day).getUTCDay();
    if (weekday !== 0 && weekday !== 6) left -= 1;
  }
  const due = new Date(day);
  return etWallClockToInstant(due.getUTCFullYear(), due.getUTCMonth() + 1, due.getUTCDate(), dueHour);
}
