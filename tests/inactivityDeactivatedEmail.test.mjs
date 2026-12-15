import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { buildAccountDeactivatedEmail } = require('../dist/inactivityWarning.js');

test('account deactivated email uses the required subject and addresses the user', () => {
  const email = buildAccountDeactivatedEmail(
    { email: 'user@example.com', firstName: 'Casey', lastName: 'Rivera' },
    ['user@example.com'],
    'no-reply@example.com',
    'support@example.com'
  );

  assert.equal(email.subject, 'Post-Award Manager (PAM) Account Deactivated');
  assert.deepEqual([...email.to], ['user@example.com']);
});
