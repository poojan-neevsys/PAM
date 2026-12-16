import test from 'node:test';
import assert from 'node:assert/strict';
import {
  daysSinceProjectStart,
  firstAndLastBudgetPeriod,
  grantCalculatedValues,
  isNewGrant,
} from '../src/grantCalculations.ts';

test('days since project start uses UTC calendar days and returns null for an invalid or missing date', () => {
  const now = new Date('2026-06-10T23:30:00Z');
  assert.equal(daysSinceProjectStart('2026-06-10', now), 0);
  assert.equal(daysSinceProjectStart('2026-06-09', now), 1);
  assert.equal(daysSinceProjectStart('2026-06-11', now), -1);
  assert.equal(daysSinceProjectStart('2026-02-30', now), null);
  assert.equal(daysSinceProjectStart(undefined, now), null);
});

test('first and last budget periods are selected by earliest start and latest end', () => {
  const periods = [
    { start: '2025-10-01', end: '2026-09-30' },
    { start: '2024-10-01', end: '2025-09-30' },
    { start: 'not-a-date', end: '2027-09-30' },
  ];
  const result = firstAndLastBudgetPeriod(periods);
  assert.deepEqual(result.first, { start: '2024-10-01', end: '2025-09-30' });
  assert.deepEqual(result.last, { start: '2025-10-01', end: '2026-09-30' });
  assert.deepEqual(firstAndLastBudgetPeriod([]), { first: null, last: null });
});

test('new grant includes today and the window boundary but excludes future and older starts', () => {
  const now = new Date('2026-06-10T12:00:00Z');
  assert.equal(isNewGrant('2026-06-10', now), true);
  assert.equal(isNewGrant('2026-05-11', now), true);
  assert.equal(isNewGrant('2026-05-10', now), false);
  assert.equal(isNewGrant('2026-06-11', now), false);
  assert.equal(isNewGrant(null, now), false);
});

test('grantCalculatedValues combines the calculated values for a grant', () => {
  const result = grantCalculatedValues(
    {
      projectPeriodStart: '2026-06-01',
      budgetPeriods: [{ start: '2026-01-01', end: '2026-12-31' }],
    },
    new Date('2026-06-10T12:00:00Z'),
  );
  assert.equal(result.daysSinceProjectStart, 9);
  assert.deepEqual(result.firstBudgetPeriod, { start: '2026-01-01', end: '2026-12-31' });
  assert.deepEqual(result.lastBudgetPeriod, { start: '2026-01-01', end: '2026-12-31' });
  assert.equal(result.newGrant, true);
});
