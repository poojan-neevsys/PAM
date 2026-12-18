import test from 'node:test';
import assert from 'node:assert/strict';
import { assignmentStatus, ASSIGNMENT_STATUS_COLORS } from '../dist/contactStore.js';

const today = '2026-12-10';

test('assignmentStatus returns Upcoming and its specified color for a future start on an open grant', () => {
  const status = assignmentStatus({ startDate: '2026-12-11', endDate: '' }, 'OPEN', today);
  assert.equal(status, 'Upcoming');
  assert.equal(ASSIGNMENT_STATUS_COLORS[status], '#005FAA');
});

test('assignmentStatus returns Expired and its specified color for an end date before today', () => {
  const status = assignmentStatus({ startDate: '2026-01-01', endDate: '2026-12-09' }, 'OPEN', today);
  assert.equal(status, 'Expired');
  assert.equal(ASSIGNMENT_STATUS_COLORS[status], '#9D9D9D');
});

test('assignmentStatus treats a CLOSED grant as Expired even when its start date is in the future', () => {
  const status = assignmentStatus({ startDate: '2026-12-11', endDate: '' }, ' closed ', today);
  assert.equal(status, 'Expired');
  assert.equal(ASSIGNMENT_STATUS_COLORS[status], '#9D9D9D');
});

test('assignmentStatus returns Active on inclusive start and end date boundaries', () => {
  const status = assignmentStatus({ startDate: today, endDate: today }, 'OPEN', today);
  assert.equal(status, 'Active');
  assert.equal(ASSIGNMENT_STATUS_COLORS[status], '#82C272');
});
