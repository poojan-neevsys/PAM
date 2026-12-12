const { test } = require('node:test');
const assert = require('node:assert/strict');

test('approval confirmation tokens are bound to the request and user and expire', async () => {
  const { issueApproveConfirmToken, verifyApproveConfirmToken } = await import('./approveConfirmAck.ts');
  const issuedAt = 1_800_000_000_000;
  const token = issueApproveConfirmToken('PA-12345678-20261212', 'reviewer@example.test', issuedAt);

  assert.equal(verifyApproveConfirmToken(token, 'PA-12345678-20261212', 'reviewer@example.test', issuedAt + 1), true);
  assert.equal(verifyApproveConfirmToken(token, 'PA-87654321-20261212', 'reviewer@example.test', issuedAt + 1), false);
  assert.equal(verifyApproveConfirmToken(token, 'PA-12345678-20261212', 'other@example.test', issuedAt + 1), false);
  assert.equal(verifyApproveConfirmToken(token, 'PA-12345678-20261212', 'reviewer@example.test', issuedAt + 30 * 60 * 1000 + 1), false);
  assert.equal(verifyApproveConfirmToken('malformed', 'PA-12345678-20261212', 'reviewer@example.test', issuedAt), false);
});
