import test from 'node:test';
import assert from 'node:assert/strict';
import { newUserFrom } from '../dist/userAdmin.js';

const validUser = { email: '  ADMIN@Example.COM ', firstName: 'Ada', lastName: 'Lovelace' };

test('new users without a selected type default to Basic and store a lowercase email', () => {
  for (const userType of ['', undefined]) {
    const user = newUserFrom({ ...validUser, userType });
    assert.equal(user.userType, 'basic');
    assert.equal(user.email, 'admin@example.com');
  }
});

test('an explicitly selected Administrator type is preserved', () => {
  const user = newUserFrom({ ...validUser, userType: 'administrator' });
  assert.equal(user.userType, 'administrator');
  assert.equal(user.email, 'admin@example.com');
});
