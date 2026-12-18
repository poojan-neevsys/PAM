import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { azurePrincipalOf, isAllowedEmailDomain, isAzureAuthOn, readAdminEmails, readAllowedEmailDomain, readDefaultGroups } = require('../dist/signIn.js');

 test('Azure auth is enabled only by a case-insensitive true setting', () => {
  assert.equal(isAzureAuthOn({ PAM_TRUST_AZURE_AUTH: ' TRUE ' }), true);
  assert.equal(isAzureAuthOn({ PAM_TRUST_AZURE_AUTH: 'yes' }), false);
  assert.equal(isAzureAuthOn({}), false);
});

test('allowed domain defaults and matches case-insensitively', () => {
  assert.equal(readAllowedEmailDomain({}), 'neevsys.com');
  assert.equal(readAllowedEmailDomain({ PAM_ALLOWED_EMAIL_DOMAIN: ' Example.COM ' }), 'example.com');
  assert.equal(isAllowedEmailDomain('Person@NEEVSYS.COM', 'neevsys.com'), true);
  assert.equal(isAllowedEmailDomain('Person@other.com', 'neevsys.com'), false);
});

test('admin and default group settings parse comma-separated values', () => {
  assert.deepEqual(readAdminEmails({ PAM_ADMIN_EMAILS: ' Admin@neevsys.com, ,second@neevsys.com ' }), [
    'admin@neevsys.com',
    'second@neevsys.com',
  ]);
  assert.deepEqual(readDefaultGroups({}), ['ALL_USERS']);
  assert.deepEqual(readDefaultGroups({ PAM_DEFAULT_GROUPS: 'TEAM_A, TEAM_B,TEAM_A' }), ['TEAM_A', 'TEAM_B']);
});

test('Azure principal reads the email header and name claim', () => {
  const principal = Buffer.from(JSON.stringify({ claims: [{ typ: 'name', val: 'Taylor Example' }] })).toString('base64');
  assert.deepEqual(azurePrincipalOf(' Taylor@neevsys.com ', principal), {
    email: 'Taylor@neevsys.com',
    displayName: 'Taylor Example',
  });
  assert.equal(azurePrincipalOf('not-an-email', principal), undefined);
});

test('Azure principal rejects an overlength email header instead of accepting a truncated identity', () => {
  const principal = Buffer.from(JSON.stringify({ claims: [] })).toString('base64');
  assert.equal(azurePrincipalOf(`a@b.com${' '.repeat(247)}extra`, principal), undefined);
});
