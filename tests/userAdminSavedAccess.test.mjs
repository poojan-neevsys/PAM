import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { createUser, savedAccessFor, setUserGroups } from '../dist/userAdmin.js';

const directory = mkdtempSync(join(tmpdir(), 'pam-saved-access-'));
const dbPath = join(directory, 'pam.db');
after(() => rmSync(directory, { recursive: true, force: true }));

test('savedAccessFor maps a normalized email to the PAM user status and groups', () => {
  createUser(dbPath, {
    email: 'pam.user@example.gov',
    firstName: 'Pam',
    lastName: 'User',
    userType: 'basic',
  });
  setUserGroups(dbPath, 'pam.user@example.gov', {
    role: 'ROLE_GMS',
    portfolio: 'Portfolio A',
    features: ['FEATURE_MPA'],
  });

  const access = savedAccessFor(dbPath, '  PAM.USER@EXAMPLE.GOV  ');
  assert.equal(access?.active, true);
  assert.deepEqual(access?.groups, ['ALL_USERS', 'FEATURE_MPA', 'Portfolio A', 'ROLE_GMS']);
});

test('savedAccessFor returns undefined when the email has no PAM user', () => {
  assert.equal(savedAccessFor(dbPath, 'unmapped@example.gov'), undefined);
});
