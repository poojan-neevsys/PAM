import test from 'node:test';
import assert from 'node:assert/strict';
import { paaActive45Candidates } from '../dist/nightlyAlertRefresh.js';

test('PAA Active 45+ Days includes day 45 and excludes day 44, day 365, and completed applications', () => {
  const rows = [
    { applicationNumber: 'DAY-44', fain: 'F-44', dateReceived: '2025-01-02', status: 'Open' },
    { applicationNumber: 'DAY-45', fain: 'F-45', dateReceived: '2025-01-01', status: 'Open' },
    { applicationNumber: 'DAY-365', fain: 'F-365', dateReceived: '2024-02-16', status: 'Open' },
    { applicationNumber: 'COMPLETE', fain: 'F-C', dateReceived: '2025-01-01', status: 'Completed' }
  ];

  const candidates = paaActive45Candidates(rows, '2025-02-15');
  assert.deepEqual(candidates.map(({ subjectKey, grantFain }) => ({ subjectKey, grantFain })), [
    { subjectKey: 'DAY-45', grantFain: 'F-45' }
  ]);
});
