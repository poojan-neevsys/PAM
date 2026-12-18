const assert = require('node:assert/strict');
const test = require('node:test');

const { parseDecisionEmail } = require('../dist/mpaDecision.js');

test('parses an Approved decision, request ID, and 36-character key from the email', () => {
  const key = '12345678-1234-1234-1234-123456789012';
  const result = parseDecisionEmail(
    'Approved Payment Request PA-12345678-20261212',
    `Decision Key (DO NOT EDIT): ${key}\n`
  );
  assert.deepEqual(result, {
    action: 'Approve',
    requestRef: 'PA-12345678-20261212',
    decisionKey: key,
  });
});

test('uses Rejected when Approved is absent, and Cancel otherwise', () => {
  assert.equal(parseDecisionEmail('Rejected Payment Request PA-12345678-20261212', '').action, 'Reject');
  assert.equal(parseDecisionEmail('Payment Request PA-12345678-20261212', '').action, 'Cancel');
});

test('Approved takes precedence when both decision words occur in the subject', () => {
  assert.equal(parseDecisionEmail('Rejected and Approved Payment Request PA-12345678-20261212', '').action, 'Approve');
});
