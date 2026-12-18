import assert from 'node:assert/strict';
import test from 'node:test';
import { isSf425Review, sf425ReviewCandidates } from '../dist/nightlyAlertRefresh.js';

test('isSf425Review applies the submit-date window and required report fields', () => {
  const today = '2025-01-15';
  assert.equal(isSf425Review('2025-01-15', '2025-02-01', null, 'Submitted', today), true);
  assert.equal(isSf425Review('2025-01-02', '2025-02-01', null, 'Submitted', today), true);
  assert.equal(isSf425Review('2025-01-01', '2025-02-01', null, 'Submitted', today), false);
  assert.equal(isSf425Review('2025-01-16', '2025-02-01', null, 'Submitted', today), false);
  assert.equal(isSf425Review('2025-01-15', null, null, 'Submitted', today), false);
  assert.equal(isSf425Review('2025-01-15', '2025-02-01', '2025-01-14', 'Submitted', today), false);
});

test('isSf425Review excludes both HQ decision statuses regardless of case or surrounding whitespace', () => {
  for (const status of ['HQ APPROVED', 'hq rejected', ' HQ APPROVED ']) {
    assert.equal(isSf425Review('2025-01-15', '2025-02-01', null, status, '2025-01-15'), false);
  }
});

test('sf425ReviewCandidates returns one candidate per qualifying document number', () => {
  const candidates = sf425ReviewCandidates([
    { documentNumber: ' DOC-1 ', grantFain: 'F1', submitDate: '2025-01-15', dueDate: '2025-02-01', agencyReviewDate: null, status: 'Submitted' },
    { documentNumber: 'DOC-1', grantFain: 'F2', submitDate: '2025-01-15', dueDate: '2025-02-01', agencyReviewDate: null, status: 'Submitted' },
    { documentNumber: 'DOC-2', grantFain: 'F3', submitDate: '2025-01-15', dueDate: '2025-02-01', agencyReviewDate: null, status: 'HQ REJECTED' }
  ], '2025-01-15');
  assert.deepEqual(candidates, [{ subjectKey: 'DOC-1', grantFain: null }]);
});
