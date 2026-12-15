// AB#ST-028, criterion 1 (BR-GEN-06): PAM holds ACF grants whose project period starts on or after October 1, 2019.
// A grant whose project period starts before this date is not held in PAM.

export const PAM_DATA_START_DATE = '2019-10-01';

// Reads the calendar date (YYYY-MM-DD, optionally followed by a time) at the start of a value.
// Returns null when the value is not such a date.
function calendarDatePrefix(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4}-\d{2}-\d{2})(?:$|[T ])/.exec(value.trim());
  if (!match) return null;
  const date = match[1];
  // Reject impossible dates such as 2019-13-45.
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return null;
  return date;
}

// AB#ST-028, criterion 1: true when the project period start of a grant is known and before October 1, 2019, which
// means PAM does not hold the grant. A missing or unreadable start date returns false here; use isHeldInPam when the
// grant must be verified as in scope before it is held.
export function isBeforePamDataStart(projectStart: unknown): boolean {
  const date = calendarDatePrefix(projectStart);
  if (date === null) return false;
  return date < PAM_DATA_START_DATE;
}

// AB#ST-028, criterion 1 (BR-GEN-06): fail-closed scope check. Returns true only when the project period start is a
// valid calendar date on or after October 1, 2019. A missing, malformed or pre-cutoff start date returns false, so an
// unverified grant is never held.
export function isHeldInPam(projectStart: unknown): boolean {
  const date = calendarDatePrefix(projectStart);
  if (date === null) return false;
  return date >= PAM_DATA_START_DATE;
}
