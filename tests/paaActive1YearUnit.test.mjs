import test from 'node:test';
import assert from 'node:assert/strict';
import { paaActive1YearCandidates } from '../dist/nightlyAlertRefresh.js';

test('PAA Active 1+ Year includes applications at 365 days and beyond', () => {
  const candidates = paaActive1YearCandidates(
    [
      { applicationNumber: 'PAA-365', fain: 'F-1', dateReceived: '2024-01-02', status: 'Open' },
      { applicationNumber: 'PAA-366', fain: 'F-2', dateReceived: '2024-01-01', status: 'In Progress' },
      { applicationNumber: 'PAA-364', fain: 'F-3', dateReceived: '2024-01-03', status: 'Open' },
    ],
    '2025-01-01'
  );

  assert.deepEqual(candidates, [
    { subjectKey: 'PAA-365', grantFain: 'F-1' },
    { subjectKey: 'PAA-366', grantFain: 'F-2' },
  ]);
});

test('PAA Active 1+ Year excludes complete applications and invalid received dates', () => {
  const candidates = paaActive1YearCandidates(
    [
      { applicationNumber: 'PAA-COMPLETE', fain: 'F-1', dateReceived: '2024-01-02', status: 'Completed' },
      { applicationNumber: 'PAA-COMPLETE-CASE', fain: 'F-2', dateReceived: '2024-01-02', status: ' COMPLETE ' },
      { applicationNumber: 'PAA-INVALID-DATE', fain: 'F-3', dateReceived: '2024-02-30', status: 'Open' },
    ],
    '2025-01-01'
  );

  assert.deepEqual(candidates, []);
});