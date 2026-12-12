import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertStoredRequestStatus,
  displayRequestStatus,
  isDecidedRequest,
  STORED_REQUEST_STATUSES,
} from './paymentRequestAlerts.ts';

test('accepts exactly the supported stored request statuses', () => {
  for (const status of STORED_REQUEST_STATUSES) {
    assert.equal(assertStoredRequestStatus(status), status);
  }
  assert.throws(() => assertStoredRequestStatus('Overdue'), /Invalid payment request status/);
  assert.throws(() => assertStoredRequestStatus('Due Soon'), /Invalid payment request status/);
});

test('recognizes each terminal status as decided, ignoring case and surrounding spaces', () => {
  for (const status of ['Approved', 'Rejected', 'Cancelled', 'Return of Funds']) {
    assert.equal(isDecidedRequest({ status: ` ${status.toLowerCase()} `, decision: '' }), true);
  }
  assert.equal(isDecidedRequest({ status: 'Open', decision: 'Approved' }), true);
  assert.equal(isDecidedRequest({ status: 'Open', decision: '' }), false);
});

test('calculates displayed statuses from the due time without changing the stored status', () => {
  const now = new Date('2026-12-14T12:00:00Z');
  const open = { status: 'Open', decision: '', dueAt: '' };
  assert.equal(displayRequestStatus(open, now), 'In Progress');
  assert.equal(open.status, 'Open');
  assert.equal(
    displayRequestStatus({ status: 'Open', decision: '', dueAt: '2026-12-14T13:00:00Z' }, now),
    'Due Soon'
  );
  assert.equal(
    displayRequestStatus({ status: 'Needs Routing', decision: '', dueAt: '2026-12-13T12:00:00Z' }, now),
    'Overdue'
  );
});