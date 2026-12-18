import test from 'node:test';
import assert from 'node:assert/strict';
import { isSf425Review14Days, sf425Review14Candidates } from '../dist/nightlyAlertRefresh.js';

test('SF-425 Review 14+ Days includes the exact 14-day boundary and excludes newer submissions', () => {
  assert.equal(isSf425Review14Days('2025-02-06', '2025-03-01', null, 'In Review', '2025-02-20'), true);
  assert.equal(isSf425Review14Days('2025-02-07', '2025-03-01', null, 'In Review', '2025-02-20'), false);
});

test('SF-425 Review 14+ Days requires an open Review report with valid dates', () => {
  assert.equal(isSf425Review14Days('2025-02-06', null, null, 'In Review', '2025-02-20'), false);
  assert.equal(isSf425Review14Days('2025-02-06', '2025-03-01', '2025-02-10', 'In Review', '2025-02-20'), false);
  assert.equal(isSf425Review14Days('2025-02-06', '2025-03-01', null, 'HQ APPROVED', '2025-02-20'), false);
  assert.equal(isSf425Review14Days('2025-02-30', '2025-03-01', null, 'In Review', '2025-02-20'), false);
});

test('SF-425 Review 14+ Days candidates are unique by trimmed document number', () => {
  const rows = [
    { documentNumber: ' DOC-1 ', grantFain: 'F1', submitDate: '2025-02-06', dueDate: '2025-03-01', agencyReviewDate: null, status: 'In Review' },
    { documentNumber: 'DOC-1', grantFain: 'F2', submitDate: '2025-02-06', dueDate: '2025-03-01', agencyReviewDate: null, status: 'In Review' },
    { documentNumber: 'DOC-2', grantFain: 'F3', submitDate: '2025-02-07', dueDate: '2025-03-01', agencyReviewDate: null, status: 'In Review' },
  ];
  const candidates = sf425Review14Candidates(rows, '2025-02-20').map(({ subjectKey, grantFain }) => ({ subjectKey, grantFain }));
  assert.deepEqual(candidates, [{ subjectKey: 'DOC-1', grantFain: null }]);
});
