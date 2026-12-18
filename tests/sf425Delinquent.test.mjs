import test from 'node:test';
import assert from 'node:assert/strict';
import { isSf425Delinquent, sf425DelinquentCandidates } from '../dist/nightlyAlertRefresh.js';

const today = '2026-12-15';

test('SF-425 delinquency includes today and dates within the prior 14 days', () => {
  assert.equal(isSf425Delinquent(null, today, today), true);
  assert.equal(isSf425Delinquent('', '2026-12-02', today), true);
});

test('SF-425 delinquency excludes the 14-day boundary, future dates, submitted reports, and invalid dates', () => {
  assert.equal(isSf425Delinquent(null, '2026-12-01', today), false);
  assert.equal(isSf425Delinquent(null, '2026-12-16', today), false);
  assert.equal(isSf425Delinquent('2026-12-14', '2026-12-15', today), false);
  assert.equal(isSf425Delinquent(null, '2026-02-30', today), false);
});

test('candidate calculation emits one candidate per qualifying document number', () => {
  const candidates = sf425DelinquentCandidates(
    [
      { documentNumber: ' DOC-1 ', grantFain: 'A', submitDate: null, dueDate: '2026-12-01' },
      { documentNumber: 'DOC-1', grantFain: 'B', submitDate: null, dueDate: '2026-12-02' },
      { documentNumber: 'DOC-2', grantFain: 'C', submitDate: null, dueDate: '2026-12-15' }
    ],
    today
  ).map(({ subjectKey, grantFain }) => ({ subjectKey, grantFain }));

  assert.deepEqual(candidates, [
    { subjectKey: 'DOC-1', grantFain: null },
    { subjectKey: 'DOC-2', grantFain: null }
  ]);
});
