import test from 'node:test';
import assert from 'node:assert/strict';
import { ueiExp60Candidates } from '../dist/nightlyAlertRefresh.js';

test('UEI Exp 60 uses an exclusive 30-day and inclusive 60-day boundary and includes all recipient grants', () => {
  const rows = [
    { fain: 'F-30', recipient: 'R-30', uei: 'UEI-30', expiration: '2026-01-31' },
    { fain: 'F-61', recipient: 'R-61', uei: 'UEI-61', expiration: '2026-03-03' },
    { fain: 'F-60', recipient: 'R-60', uei: 'UEI-60', expiration: '2026-03-02' },
    { fain: 'F-60-OTHER', recipient: 'R-60', uei: null, expiration: null },
  ];

  assert.deepEqual(ueiExp60Candidates(rows, '2026-01-01'), [
    { subjectKey: 'F-60', grantFain: 'F-60' },
    { subjectKey: 'F-60-OTHER', grantFain: 'F-60-OTHER' },
  ]);
});

test('UEI Exp 60 ignores invalid dates and recipients without a UEI', () => {
  const rows = [
    { fain: 'F-BAD-DATE', recipient: 'R-BAD-DATE', uei: 'UEI-BAD', expiration: '2026-02-30' },
    { fain: 'F-NO-UEI', recipient: 'R-NO-UEI', uei: '  ', expiration: '2026-02-15' },
  ];

  assert.deepEqual(ueiExp60Candidates(rows, '2026-01-01'), []);
});
