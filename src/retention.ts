// AB#ST-013 (NFR-AUD-05): retention. Payment request records, decisions, emails and history are kept for at least 6 years
// (ACF records schedule). This module holds the minimum retention period and the rule that an item younger than that period
// is retained. Nothing in PAM deletes these records; any future clean-up must use isPastMinimumRetention before it removes
// a record, so an item less than 6 years old is never removed.
// Assumption: "6 years" is counted in calendar years from the item's date (its timestamp), against the current time.

export const MINIMUM_RETENTION_YEARS = 6;

// AB#ST-013, criterion 1: the earliest date an item can be removed. Any item dated after this instant is still inside the
// minimum retention period.
export function retentionCutoff(now: Date = new Date()): Date {
  const cutoff = new Date(now.getTime());
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - MINIMUM_RETENTION_YEARS);
  return cutoff;
}

// AB#ST-013, criterion 1: true when the item is at least 6 years old, so only then may it be considered for removal.
// An item less than 6 years old (or with an invalid date) is not past the minimum retention period.
export function isPastMinimumRetention(itemDate: Date, now: Date = new Date()): boolean {
  if (Number.isNaN(itemDate.getTime())) return false;
  return itemDate.getTime() <= retentionCutoff(now).getTime();
}

// AB#ST-013, criterion 1: true when the item must still be kept (less than 6 years old, or undated).
export function mustRetain(itemDate: Date | null | undefined, now: Date = new Date()): boolean {
  if (itemDate === null || itemDate === undefined) return true;
  return !isPastMinimumRetention(itemDate, now);
}

// AB#ST-013, criterion 1: the record kinds this rule covers (payment request records, decisions, emails and history).
export const RETAINED_RECORD_KINDS = ['paymentRequest', 'decision', 'email', 'history'] as const;
export type RetainedRecordKind = (typeof RETAINED_RECORD_KINDS)[number];

// AB#ST-013, criterion 1: splits a set of records of one kind into the records that must be retained (and so stay
// retrievable) and the records that are past the minimum retention period. Nothing younger than 6 years is ever returned
// in `removable`. Storage and reads of these records must go through this split before any removal.
export function applyRetention<T>(
  records: readonly T[],
  dateOf: (record: T) => Date | null | undefined,
  now: Date = new Date()
): { retained: T[]; removable: T[] } {
  const retained: T[] = [];
  const removable: T[] = [];
  for (const record of records) {
    if (mustRetain(dateOf(record), now)) retained.push(record);
    else removable.push(record);
  }
  return { retained, removable };
}
