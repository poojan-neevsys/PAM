import test from 'node:test';
import assert from 'node:assert/strict';
import { ncc30DaysCandidates } from '../dist/nightlyAlertRefresh.js';

function addDays(day, count) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

test('ncc30DaysCandidates includes day 0 and day 30, excluding days outside the window', () => {
  const today = '2025-06-01';
  const offsets = [-1, 0, 30, 31];
  const nccs = offsets.map((_, index) => ({
    applicationNumber: `APP-${index}`,
    grantId: index + 1,
    fain: `FAIN-${index}`,
    status: 'Open',
    projectEnd: '2026-01-01',
  }));
  const budgets = offsets.map((offset, index) => ({
    grantId: index + 1,
    documentNumber: `DOC-${index}`,
    budgetStart: '2025-01-01',
    budgetEnd: addDays(today, offset),
  }));

  const subjectKeys = Array.from(ncc30DaysCandidates(nccs, budgets, today), ({ subjectKey }) => subjectKey);
  assert.deepEqual(subjectKeys, ['APP-1', 'APP-2']);
});

test('ncc30DaysCandidates excludes complete NCCs and the last budget period', () => {
  const candidates = ncc30DaysCandidates(
    [
      {
        applicationNumber: 'COMPLETE',
        grantId: 1,
        fain: 'FAIN-1',
        status: 'Complete',
        projectEnd: '2026-01-01',
      },
      {
        applicationNumber: 'LAST-PERIOD',
        grantId: 2,
        fain: 'FAIN-2',
        status: 'Open',
        projectEnd: '2025-06-30',
      },
    ],
    [
      { grantId: 1, documentNumber: 'DOC-1', budgetStart: '2025-01-01', budgetEnd: '2025-06-30' },
      { grantId: 2, documentNumber: 'DOC-2', budgetStart: '2025-01-01', budgetEnd: '2025-06-30' },
    ],
    '2025-06-30'
  );

  assert.deepEqual(Array.from(candidates, ({ subjectKey }) => subjectKey), []);
});
