// AB#ST-019, criterion 1: planned maintenance windows must fall outside business hours, 7:00 AM to 8:00 PM Eastern Time,
// Monday to Friday. This module checks a proposed window (server side) and returns the reason it is refused, if any.

const ZONE = 'America/New_York';
const BUSINESS_OPEN_MINUTES = 7 * 60; // 7:00 AM ET
const BUSINESS_CLOSE_MINUTES = 20 * 60; // 8:00 PM ET
const MINUTE_MS = 60_000;

interface EtParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
}

function etParts(t: Date): EtParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(t);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute') };
}

// The offset of Eastern Time from UTC at instant t, in milliseconds (negative west of Greenwich).
function etOffsetMs(t: Date): number {
  const p = etParts(t);
  const wallAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  const truncated = Math.floor(t.getTime() / MINUTE_MS) * MINUTE_MS;
  return wallAsUtc - truncated;
}

// The instant at which Eastern wall-clock time y-m-d hh:mm occurs (daylight saving aware).
function etWallToInstant(year: number, month: number, day: number, minutesOfDay: number): number {
  const wall = Date.UTC(year, month - 1, day, 0, 0) + minutesOfDay * MINUTE_MS;
  const first = wall - etOffsetMs(new Date(wall));
  return wall - etOffsetMs(new Date(first));
}

// AB#ST-019, criterion 1: true when the instant falls in business hours (7:00 AM to 8:00 PM ET, Monday to Friday).
export function isInBusinessHours(t: Date): boolean {
  const p = etParts(t);
  const dow = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
  const minutes = p.hour * 60 + p.minute;
  return dow >= 1 && dow <= 5 && minutes >= BUSINESS_OPEN_MINUTES && minutes < BUSINESS_CLOSE_MINUTES;
}

// AB#ST-019, criterion 1: returns null when the planned window [start, end) lies entirely outside business hours,
// otherwise the message to show. Business periods are checked for every Eastern calendar day the window touches.
export function checkMaintenanceWindow(start: Date, end: Date): string | null {
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 'Enter a valid start and end time.';
  if (end.getTime() <= start.getTime()) return 'The window must end after it starts.';
  const s = start.getTime();
  const e = end.getTime();
  const p = etParts(start);
  // Start one day early so a period that began on the previous Eastern day is also checked.
  for (let k = -1; ; k++) {
    const baseUtc = Date.UTC(p.year, p.month - 1, p.day + k);
    const d = new Date(baseUtc);
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const dd = d.getUTCDate();
    const periodStart = etWallToInstant(y, m, dd, BUSINESS_OPEN_MINUTES);
    if (periodStart >= e) break;
    const dow = d.getUTCDay();
    if (dow >= 1 && dow <= 5) {
      const periodEnd = etWallToInstant(y, m, dd, BUSINESS_CLOSE_MINUTES);
      if (periodStart < e && periodEnd > s) {
        return 'Planned maintenance must fall outside business hours: 7:00 AM to 8:00 PM ET, Monday to Friday.';
      }
    }
  }
  return null;
}

export interface PlannedMaintenance {
  start: Date;
  end: Date;
  announcement: string;
}

export type MaintenanceAnnouncer = (announcement: string) => void;

// Default announcement channel: write the notice to the server log. Callers may pass their own announcer.
const defaultAnnouncer: MaintenanceAnnouncer = (announcement) => {
  console.info(announcement);
};

// AB#ST-019, criterion 1: the window-setting operation. The window is validated server side with
// checkMaintenanceWindow; a window that overlaps business hours is refused and nothing is announced.
// An accepted window is announced once through the announcer. Returns the accepted window or throws.
export function scheduleMaintenanceWindow(
  start: Date,
  end: Date,
  announce: MaintenanceAnnouncer = defaultAnnouncer,
): PlannedMaintenance {
  const problem = checkMaintenanceWindow(start, end);
  if (problem !== null) {
    throw new RangeError(problem);
  }
  // AB#ST-019, criterion 1: accepted planned maintenance is announced.
  const announcement =
    `Planned maintenance scheduled from ${start.toISOString()} to ${end.toISOString()} ` +
    '(outside business hours: 7:00 AM to 8:00 PM ET, Monday to Friday).';
  announce(announcement);
  return { start: new Date(start.getTime()), end: new Date(end.getTime()), announcement };
}
