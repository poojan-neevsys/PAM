import { NightlyChainStep } from './steps';

const MINUTE_MS = 60_000;

export const HOUR_MS = 60 * MINUTE_MS;

const DAY_MS = 24 * HOUR_MS;

const EASTERN_TIME_ZONE = 'America/New_York';

const easternParts = new Intl.DateTimeFormat('en-US', {
  timeZone: EASTERN_TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});

// Eastern wall-clock time of an instant, expressed as milliseconds of the same wall-clock values read as UTC.
function easternWallClock(instant: Date): number {
  const parts: Record<string, number> = {};
  for (const part of easternParts.formatToParts(instant)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute, parts.second);
}

// The instant whose Eastern wall-clock time is the given wall-clock value (daylight saving time handled by two passes).
function easternWallToInstant(wall: number): Date {
  const offsetAt = (t: number) => easternWallClock(new Date(t)) - t;
  const first = wall - offsetAt(wall);
  return new Date(wall - offsetAt(first));
}

// AB#ST-015, criterion 1: the instant each step is due. The chain belongs to the Eastern night closest to its start
// (a start at 11 PM, or a manual start later that night, anchors on the same night). A step whose time is earlier than the
// previous step's time falls on the next day (for example 00:00 after 23:00). The night starts at noon of the anchor day, so a
// first step before noon (for example 05:00) is on the morning after it. A step already due runs at once.
export function scheduledInstants(steps: readonly NightlyChainStep[], chainStart: Date): Date[] {
  const anchorDay = Math.floor((easternWallClock(chainStart) - 12 * HOUR_MS) / DAY_MS) * DAY_MS;
  let dayOffset = 0;
  let previousMinutes = 12 * 60;
  return steps.map((step) => {
    const [hours, minutes] = step.scheduledAt.split(':').map(Number);
    const dayMinutes = hours * 60 + minutes;
    if (dayMinutes < previousMinutes) dayOffset += 1;
    previousMinutes = dayMinutes;
    return easternWallToInstant(anchorDay + dayOffset * DAY_MS + dayMinutes * MINUTE_MS);
  });
}

// AB#ST-051, criterion 1 (TR-JOB-04): the instant of an "HH:MM" Eastern wall-clock time on the Eastern calendar day of `now`,
// or `dayOffset` Eastern calendar days later (AB#PAM-10, criterion 1: the calendar day is counted directly, not in elapsed hours).
export function easternInstantOnDay(now: Date, scheduledAt: string, dayOffset = 0): Date {
  const [hours, minutes] = scheduledAt.split(':').map(Number);
  const dayStart = Math.floor(easternWallClock(now) / DAY_MS) * DAY_MS + dayOffset * DAY_MS;
  return easternWallToInstant(dayStart + hours * HOUR_MS + minutes * MINUTE_MS);
}

// Waits until the given instant. Returns at once when the instant has passed.
export function sleepUntil(dueAt: Date): Promise<void> {
  const delay = dueAt.getTime() - Date.now();
  if (delay <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, delay));
}
