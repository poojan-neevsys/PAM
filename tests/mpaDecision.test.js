const test = require('node:test');
const assert = require('node:assert/strict');
const { requestActionAllowed, isRequestDecided, isRequestOverdue } = require('../dist/mpaDecision.js');

function facts(overrides = {}) {
  return {
    status: 'Pending',
    decision: '',
    requestReason: 'Payment for services',
    requestedAmount: '125.00',
    dueAt: '2026-12-12T12:00:00.000Z',
    nowMs: Date.parse('2026-12-12T11:00:00.000Z'),
    ...overrides,
  };
}

test('Approve, Reject, and Confirm Return of Funds require reason, amount, and a request that is not overdue or decided', () => {
  for (const action of ['Approve', 'Reject', 'Confirm Return of Funds']) {
    assert.equal(requestActionAllowed(action, facts()), true);
    assert.equal(requestActionAllowed(action, facts({ requestReason: '  ' })), false);
    assert.equal(requestActionAllowed(action, facts({ requestedAmount: '' })), false);
    assert.equal(requestActionAllowed(action, facts({ nowMs: Date.parse('2026-12-12T12:00:00.001Z') })), false);
    assert.equal(requestActionAllowed(action, facts({ decision: 'Approved' })), false);
  }
});

test('Update Request and Update Routing require a request that is not overdue or decided', () => {
  for (const action of ['Update Request', 'Update Routing']) {
    assert.equal(requestActionAllowed(action, facts({ requestReason: '', requestedAmount: '' })), true);
    assert.equal(requestActionAllowed(action, facts({ nowMs: Date.parse('2026-12-12T12:00:00.001Z') })), false);
    assert.equal(requestActionAllowed(action, facts({ status: 'Rejected' })), false);
  }
});

test('Cancel is allowed when overdue but not when decided', () => {
  assert.equal(requestActionAllowed('Cancel', facts({ nowMs: Date.parse('2026-12-13T00:00:00.000Z') })), true);
  assert.equal(requestActionAllowed('Cancel', facts({ decision: 'Cancelled' })), false);
});

test('decision status and due-time boundaries are recognized', () => {
  assert.equal(isRequestDecided(facts({ status: 'Cancelled' })), true);
  assert.equal(isRequestDecided(facts({ status: 'Pending' })), false);
  assert.equal(isRequestOverdue(facts()), false);
  assert.equal(isRequestOverdue(facts({ nowMs: Date.parse('2026-12-12T12:00:00.001Z') })), true);
  assert.equal(isRequestOverdue(facts({ dueAt: 'unknown' })), false);
});
