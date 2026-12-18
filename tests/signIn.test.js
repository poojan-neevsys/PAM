const test = require('node:test');
const assert = require('node:assert/strict');

const { noAccessPage, safeReturnPath, ssoRedirectLocation } = require('../dist/signIn.js');

test('safeReturnPath preserves local paths and rejects external or unsafe targets', () => {
  assert.equal(safeReturnPath('/home?tab=1'), '/home?tab=1');
  assert.equal(safeReturnPath('//example.com'), '/');
  assert.equal(safeReturnPath('https://example.com'), '/');
  assert.equal(safeReturnPath('/\\example.com'), '/');
});

test('ssoRedirectLocation encodes a callback that retains the requested local path', () => {
  const location = ssoRedirectLocation('https://sso.example/login', '/home?tab=1');
  const url = new URL(location);
  assert.equal(url.origin, 'https://sso.example');
  const callback = new URL(url.searchParams.get('returnTo'), 'https://pam.example');
  assert.equal(callback.pathname, '/sign-in');
  assert.equal(callback.searchParams.get('next'), '/home?tab=1');
});

test('noAccessPage renders the configured support mailbox as escaped text and a mailto link', () => {
  const page = noAccessPage('help&support@example.org');
  assert.match(page, /<h1>No access<\/h1>/);
  assert.match(page, /mailto:help&amp;support@example\.org/);
  assert.match(page, /help&amp;support@example\.org/);
});
