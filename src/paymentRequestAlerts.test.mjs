import test from 'node:test';
import assert from 'node:assert/strict';
import { displayRequestStatus, STORED_REQUEST_STATUSES } from './paymentRequestAlerts.ts';

test('displayRequestStatus maps Open to In Progress when no time-based status applies', () => {
  const input = { status: 'Open', decision: '', dueAt: '' };
  assert.equal(displayRequestStatus(input, new Date('2026-12-12T12:00:00Z')), 'In Progress');
  assert.equal(input.status, 'Open');
});

test('displayRequestStatus calculates Overdue from the due time', () => {
  assert.equal(
    displayRequestStatus(
      { status: 'Open', decision: '', dueAt: '2026-12-11T12:00:00Z' },
      new Date('2026-12-12T12:00:00Z')
    ),
    'Overdue'
  );
});

test('displayRequestStatus calculates Due Soon from the due time', () => {
  assert.equal(
    displayRequestStatus(
      { status: 'Open', decision: '', dueAt: '2026-12-12T13:00:00Z' },
      new Date('2026-12-12T12:00:00Z')
    ),
    'Due Soon'
  );
});

test('stored request statuses exclude calculated statuses', () => {
  assert.deepEqual([...STORED_REQUEST_STATUSES], [
    'Open',
    'Needs Routing',
    'Approved',
    'Rejected',
    'Cancelled',
    'Return of Funds',
  ]);
  assert.equal(STORED_REQUEST_STATUSES.includes('Overdue'), false);
  assert.equal(STORED_REQUEST_STATUSES.includes('Due Soon'), false);
});
