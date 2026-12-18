const { test } = require('node:test');
const assert = require('node:assert/strict');
// AB#ST-029, criterion 3: the decided-request rule (isDecidedRequest) lives in paymentRequestAlerts; the built module uses it.
const { requestActions } = require('../dist/PaymentRequestDetail.js');
const dueAt = '2030-01-01T12:00:00.000Z';
const beforeDue = Date.parse(dueAt) - 1;
const actions = (state) => Array.from(requestActions({
  status: 'Open', decision: '', requestReason: 'Other', dueAt, nowMs: beforeDue, ...state,
}));

test('offers the Needs Routing actions when not overdue', () => {
  assert.deepEqual(actions({ status: 'Needs Routing' }), ['Update Routing', 'Update Request', 'Cancel']);
});

test('offers decision actions for Open and In Review requests by reason', () => {
  assert.deepEqual(actions({ status: 'Open', requestReason: 'Other' }), ['Approve', 'Reject', 'Update Routing', 'Update Request', 'Cancel']);
  assert.deepEqual(actions({ status: 'In Review', requestReason: 'Other' }), ['Approve', 'Reject', 'Update Routing', 'Update Request', 'Cancel']);
  assert.deepEqual(actions({ status: 'In Review', requestReason: 'Return of Funds' }), ['Confirm Return of Funds', 'Update Routing', 'Update Request', 'Cancel']);
});

// Overdue is "due < now" (BR-MPA-70), the same rule as the server-side check (mpaDecision.isRequestOverdue). The exact due
// instant is open decision D-009 (see paymentRequestAlerts.OPEN_QUESTION_D009), so it is not asserted here.
test('offers only Cancel once past the due time for routed and unrouted requests', () => {
  const pastDue = Date.parse(dueAt) + 1;
  assert.deepEqual(actions({ status: 'Needs Routing', nowMs: pastDue }), ['Cancel']);
  assert.deepEqual(actions({ status: 'In Review', nowMs: pastDue }), ['Cancel']);
});

test('offers no actions for decided or cancelled requests', () => {
  for (const decision of ['Approved', 'Rejected', 'Return of Funds']) {
    assert.deepEqual(actions({ decision }), []);
  }
  assert.deepEqual(actions({ status: 'Cancelled' }), []);
});
