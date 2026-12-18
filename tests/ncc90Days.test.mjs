import test from 'node:test';
import assert from 'node:assert/strict';
import { ncc90DaysCandidates } from '../dist/nightlyAlertRefresh.js';

const budget = (grantId, budgetEnd, budgetStart = '2024-01-01') => ({
  grantId,
  documentNumber: `DOC-${grantId}`,
  budgetStart,
  budgetEnd,
});

const ncc = (grantId, applicationNumber, status = 'Open', projectEnd = '2025-12-31') => ({
  applicationNumber,
  grantId,
  fain: `FAIN-${grantId}`,
  status,
  projectEnd,
});

test('raises candidates at both inclusive day boundaries', () => {
  const candidates = ncc90DaysCandidates(
    [ncc(1, 'APP-31'), ncc(2, 'APP-90')],
    [budget(1, '2025-02-01'), budget(2, '2025-04-01')],
    '2025-01-01',
  );

  assert.deepEqual(candidates.map(({ subjectKey, grantFain }) => ({ subjectKey, grantFain })), [
    { subjectKey: 'APP-31', grantFain: 'FAIN-1' },
    { subjectKey: 'APP-90', grantFain: 'FAIN-2' },
  ]);
});

test('does not raise candidates outside the range, for completed NCCs, or in the last budget period', () => {
  const candidates = ncc90DaysCandidates(
    [
      ncc(1, 'APP-30'),
      ncc(2, 'APP-91'),
      ncc(3, 'APP-COMPLETE', 'Complete'),
      ncc(4, 'APP-LAST', 'Open', '2025-03-01'),
    ],
    [
      budget(1, '2025-01-31'),
      budget(2, '2025-04-02'),
      budget(3, '2025-02-01'),
      budget(4, '2025-03-01'),
    ],
    '2025-01-01',
  );

  assert.deepEqual(candidates, []);
});
