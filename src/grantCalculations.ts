// AB#ST-045, criterion 2 (TR-DAT-07): the calculated values days since project start, first and last budget period and
// new grant are computed when they are read, from the stored dates. They are not stored in any table. The assignment status
// is computed by assignmentStatus in contactStore.ts (BR-ASG-02), the same way.
//
// Assumptions (03_Business_Rules.md is not in the repository):
// - Days since project start = the UTC calendar day of "now" minus the project period start (yyyy-mm-dd). It is negative
//   before the start day and null when the start is not recorded.
// - First budget period = the budget period with the earliest start; last budget period = the one with the latest end.
//   Periods without a valid start and end are ignored.
// - New grant = the project period started within the last NEW_GRANT_WINDOW_DAYS days (today included).
//
// The functions have no load-time imports so the unit tests can load this file from source (the same rule as
// calculatedColumns.ts).

export const NEW_GRANT_WINDOW_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface BudgetPeriod {
  start: string;
  end: string;
}

// The day number (days since 1970-01-01, UTC) of a stored yyyy-mm-dd date; null when the value is not an exact, real date.
function dayNumber(value: string | null | undefined): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? '').trim());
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

// The UTC calendar day of `now` as a day number.
function todayNumber(now: Date): number {
  return Math.round(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / DAY_MS);
}

// AB#ST-045, criterion 2: days since the project period started; null when the start is not recorded.
export function daysSinceProjectStart(projectPeriodStart: string | null | undefined, now: Date = new Date()): number | null {
  const start = dayNumber(projectPeriodStart);
  if (start === null) return null;
  return todayNumber(now) - start;
}

// AB#ST-045, criterion 2: the first and the last budget period of a grant. Each is null when no period has a valid start and end.
export function firstAndLastBudgetPeriod(periods: readonly BudgetPeriod[]): {
  first: BudgetPeriod | null;
  last: BudgetPeriod | null;
} {
  const valid = periods
    .map((p) => ({ period: p, start: dayNumber(p.start), end: dayNumber(p.end) }))
    .filter((p) => p.start !== null && p.end !== null);
  if (valid.length === 0) return { first: null, last: null };
  // Earliest start first; on a tie the earlier end.
  const first = [...valid].sort((a, b) => (a.start as number) - (b.start as number) || (a.end as number) - (b.end as number))[0];
  // Latest end last; on a tie the later start.
  const last = [...valid].sort((a, b) => (b.end as number) - (a.end as number) || (b.start as number) - (a.start as number))[0];
  return {
    first: { start: first.period.start, end: first.period.end },
    last: { start: last.period.start, end: last.period.end },
  };
}

// AB#ST-045, criterion 2: a new grant is one whose project period started within the last NEW_GRANT_WINDOW_DAYS days.
export function isNewGrant(projectPeriodStart: string | null | undefined, now: Date = new Date()): boolean {
  const days = daysSinceProjectStart(projectPeriodStart, now);
  return days !== null && days >= 0 && days <= NEW_GRANT_WINDOW_DAYS;
}

// AB#ST-045, criterion 2: all calculated values of one grant, computed at read time.
export interface GrantCalculationInput {
  projectPeriodStart: string | null | undefined;
  budgetPeriods: readonly BudgetPeriod[];
}

export interface GrantCalculatedValues {
  daysSinceProjectStart: number | null;
  firstBudgetPeriod: BudgetPeriod | null;
  lastBudgetPeriod: BudgetPeriod | null;
  newGrant: boolean;
}

export function grantCalculatedValues(input: GrantCalculationInput, now: Date = new Date()): GrantCalculatedValues {
  const { first, last } = firstAndLastBudgetPeriod(input.budgetPeriods);
  return {
    daysSinceProjectStart: daysSinceProjectStart(input.projectPeriodStart, now),
    firstBudgetPeriod: first,
    lastBudgetPeriod: last,
    newGrant: isNewGrant(input.projectPeriodStart, now),
  };
}
