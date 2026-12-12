const test = require('node:test');
const assert = require('node:assert/strict');

test('reopen acknowledgement is bound to its request and user and expires', async () => {
  const { issueReopenAck, verifyReopenAck } = await import('../src/returnOfFundsAck.ts');
  const issuedAt = 1_800_000_000_000;
  const token = issueReopenAck('PA-12345678-20261212', 'gms@example.test', issuedAt);

  assert.equal(verifyReopenAck(token, 'PA-12345678-20261212', 'gms@example.test', issuedAt + 1_000), true);
  assert.equal(verifyReopenAck(token, 'PA-87654321-20261212', 'gms@example.test', issuedAt + 1_000), false);
  assert.equal(verifyReopenAck(token, 'PA-12345678-20261212', 'other@example.test', issuedAt + 1_000), false);
  assert.equal(verifyReopenAck(token, 'PA-12345678-20261212', 'gms@example.test', issuedAt + 30 * 60 * 1000 + 1), false);
});
