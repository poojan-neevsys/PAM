import test from 'node:test';
import assert from 'node:assert/strict';
import { ueiExp30Candidates } from '../dist/nightlyAlertRefresh.js';

test('UEI Exp 30 Days includes days 1 and 30, excludes days 0 and 31, and alerts on every grant of a qualifying recipient', () => {
  const rows = [
    { fain: 'A-1', recipient: 'RECIPIENT-A', uei: 'UEI-A', expiration: '2026-06-02' },
    { fain: 'A-2', recipient: 'RECIPIENT-A', uei: 'UEI-A', expiration: '2027-01-01' },
    { fain: 'B-1', recipient: 'RECIPIENT-B', uei: 'UEI-B', expiration: '2026-07-02' },
    { fain: 'C-1', recipient: 'RECIPIENT-C', uei: 'UEI-C', expiration: '2026-06-01' },
    { fain: 'D-1', recipient: 'RECIPIENT-D', uei: 'UEI-D', expiration: '2026-07-01' },
  ];

  const candidates = ueiExp30Candidates(rows, '2026-06-01');
  const fains = candidates.map((candidate) => candidate.subjectKey).sort();

  assert.deepEqual(fains, ['A-1', 'A-2', 'D-1']);
  assert.ok(candidates.every((candidate) => candidate.grantFain === candidate.subjectKey));
});
