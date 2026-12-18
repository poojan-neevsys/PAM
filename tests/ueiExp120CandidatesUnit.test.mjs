import test from 'node:test';
import assert from 'node:assert/strict';
import { ueiExp120Candidates } from '../dist/nightlyAlertRefresh.js';

function dayAfter(today, days) {
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

test('UEI Exp 120 includes expiration days 61 through 120 and returns all grants for that recipient', () => {
  const today = '2025-01-01';
  const rows = [
    { fain: 'A-QUALIFYING', recipient: 'Recipient A', uei: 'UEI-A', expiration: dayAfter(today, 61) },
    { fain: 'A-OTHER-GRANT', recipient: 'Recipient A', uei: null, expiration: null },
    { fain: 'B-AT-60', recipient: 'Recipient B', uei: 'UEI-B', expiration: dayAfter(today, 60) },
    { fain: 'C-AT-120', recipient: 'Recipient C', uei: 'UEI-C', expiration: dayAfter(today, 120) },
    { fain: 'D-AT-121', recipient: 'Recipient D', uei: 'UEI-D', expiration: dayAfter(today, 121) },
  ];

  const candidates = ueiExp120Candidates(rows, today).map(({ subjectKey, grantFain }) => ({ subjectKey, grantFain }));
  assert.deepEqual(candidates, [
    { subjectKey: 'A-QUALIFYING', grantFain: 'A-QUALIFYING' },
    { subjectKey: 'A-OTHER-GRANT', grantFain: 'A-OTHER-GRANT' },
    { subjectKey: 'C-AT-120', grantFain: 'C-AT-120' },
  ]);
});

test('UEI Exp 120 returns no candidates for an invalid run day', () => {
  const rows = [{ fain: 'A', recipient: 'Recipient A', uei: 'UEI-A', expiration: '2025-04-01' }];
  assert.deepEqual(ueiExp120Candidates(rows, '2025-02-30'), []);
});
