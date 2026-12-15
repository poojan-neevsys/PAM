// AB#ST-009, criteria 1-4 (FR-GRT-02, BR-GEN-09): the obligation period buckets of the Grants page chart.
// Each active grant falls in one bucket by where today falls in its current budget (obligation) period.

export const OBLIGATION_BUCKETS = [
  { key: 'first', label: 'In first 120 days' },
  { key: 'middle', label: 'In between first and last 120 days' },
  { key: 'last', label: 'In last 120 days' },
  { key: 'outside', label: 'Outside of obligation period end date' },
] as const;

export type ObligationKey = (typeof OBLIGATION_BUCKETS)[number]['key'];

const DAY_MS = 24 * 60 * 60 * 1000;
// BR-GEN-09: the first and last windows are 120 days long.
const WINDOW_DAYS = 120;

// The day number (days since 1970-01-01, UTC) of a stored yyyy-mm-dd date; null when the value is not an exact,
// real calendar date (no trailing characters, and no out-of-range month or day that Date.UTC would normalize).
function dayNumber(value: string | undefined): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const ms = Date.UTC(year, month - 1, day);
  if (Number.isNaN(ms)) return null;
  const d = new Date(ms);
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return Math.round(ms / DAY_MS);
}

// AB#ST-009, criteria 1-4 (BR-GEN-09): the bucket of a grant's current budget period (start and end, yyyy-mm-dd) for today
// (the UTC day of `now`). Null when the period is not recorded.
// Order of the checks: "Outside" when today is after the budget end; "In first 120 days" when today - start <= 120 (so a
// period shorter than 240 days counts as first); "In last 120 days" when end - today is 0 to 120; otherwise "In between".
export function obligationBucket(start: string | undefined, end: string | undefined, now: Date = new Date()): ObligationKey | null {
  const s = dayNumber(start);
  const e = dayNumber(end);
  if (s === null || e === null) return null;
  const today = Math.round(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / DAY_MS);
  if (today > e) return 'outside';
  if (today - s <= WINDOW_DAYS) return 'first';
  if (e - today <= WINDOW_DAYS) return 'last';
  return 'middle';
}

// AB#ST-009, criterion 1: the number of grants in each bucket (every bucket is present, zero when empty).
export function countObligationBuckets(buckets: readonly (ObligationKey | null)[]): Record<ObligationKey, number> {
  const counts: Record<ObligationKey, number> = { first: 0, middle: 0, last: 0, outside: 0 };
  for (const b of buckets) {
    if (b !== null) counts[b] += 1;
  }
  return counts;
}

// AB#ST-009, criterion 4: the bucket named by a ?obligation= value; undefined when it is not one of the buckets.
export function parseObligationKey(raw: string | null | undefined): ObligationKey | undefined {
  return OBLIGATION_BUCKETS.find((b) => b.key === raw)?.key;
}
