import test from 'node:test';
import assert from 'node:assert/strict';
import { ueiExpiredCandidates } from '../dist/nightlyAlertRefresh.js';

test('UEI Expired includes every grant for a recipient with an expired UEI', () => {
  const rows = [
    { fain: 'G-1', recipient: 'Recipient A', uei: 'UEI-A', expiration: '2026-01-15' },
    { fain: 'G-2', recipient: 'Recipient A', uei: null, expiration: null },
    { fain: 'G-3', recipient: 'Recipient B', uei: 'UEI-B', expiration: '2026-01-14' },
    { fain: 'G-4', recipient: 'Recipient C', uei: 'UEI-C', expiration: '2026-01-16' },
  ];

  const actual = ueiExpiredCandidates(rows, '2026-01-15').map(({ subjectKey, grantFain }) => ({ subjectKey, grantFain }));
  assert.deepEqual(actual, [
    { subjectKey: 'G-1', grantFain: 'G-1' },
    { subjectKey: 'G-2', grantFain: 'G-2' },
    { subjectKey: 'G-3', grantFain: 'G-3' },
  ]);
});

test('UEI Expired ignores missing or invalid UEI expiration data and future expiration dates', () => {
  const rows = [
    { fain: 'G-1', recipient: 'Recipient A', uei: 'UEI-A', expiration: null },
    { fain: 'G-2', recipient: 'Recipient B', uei: 'UEI-B', expiration: '2026-02-30' },
    { fain: 'G-3', recipient: 'Recipient C', uei: 'UEI-C', expiration: '2026-01-16' },
    { fain: 'G-4', recipient: 'Recipient D', uei: ' ', expiration: '2026-01-14' },
    { fain: 'G-5', recipient: ' ', uei: 'UEI-E', expiration: '2026-01-14' },
  ];

  assert.deepEqual(ueiExpiredCandidates(rows, '2026-01-15'), []);
});
