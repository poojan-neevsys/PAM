import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeEmail, newUserFrom, properCase, UserAdminError } from '../dist/userAdmin.js';

test('normalizes an email username to lowercase and rejects malformed addresses', () => {
  assert.equal(normalizeEmail('  Jane.Doe@Example.COM  '), 'jane.doe@example.com');
  assert.equal(normalizeEmail('not-an-email'), '');
});

test('properCase normalizes names and newUserFrom validates the supported user types', () => {
  assert.equal(properCase("  mARY-jANE o'NEIL  "), "Mary-Jane O'Neil");
  assert.deepEqual(
    newUserFrom({ email: 'JANE@EXAMPLE.COM', firstName: 'jANE', lastName: 'doe', userType: 'basic' }),
    { email: 'jane@example.com', firstName: 'Jane', lastName: 'Doe', userType: 'basic' }
  );
  assert.throws(
    () => newUserFrom({ email: 'jane@example.com', firstName: 'Jane', lastName: 'Doe', userType: 'owner' }),
    UserAdminError
  );
});
