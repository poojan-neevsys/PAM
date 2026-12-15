import test from 'node:test';
import assert from 'node:assert/strict';
import { paaPastEndCandidates } from '../dist/nightlyAlertRefresh.js';

test('PAA Past End Date raises for a grant ending today or a CLOSED grant', () => {
  const rows = [
    { applicationNumber: 'APP-TODAY', fain: 'F1', status: 'Open', grantStatus: 'ACTIVE', projectEnd: '2026-12-15' },
    { applicationNumber: 'APP-CLOSED', fain: 'F2', status: 'In Review', grantStatus: 'CLOSED', projectEnd: '2027-12-15' },
  ];

  assert.deepEqual(paaPastEndCandidates(rows, '2026-12-15'), [
    { subjectKey: 'APP-TODAY', grantFain: 'F1' },
    { subjectKey: 'APP-CLOSED', grantFain: 'F2' },
  ]);
});

test('PAA Past End Date excludes completed amendments and grants ending after today', () => {
  const rows = [
    { applicationNumber: 'APP-COMPLETE', fain: 'F1', status: 'Completed', grantStatus: 'ACTIVE', projectEnd: '2026-12-01' },
    { applicationNumber: 'APP-FUTURE', fain: 'F2', status: 'Open', grantStatus: 'ACTIVE', projectEnd: '2026-12-16' },
  ];

  assert.deepEqual(paaPastEndCandidates(rows, '2026-12-15'), []);
});
