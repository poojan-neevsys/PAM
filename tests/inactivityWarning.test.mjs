import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInactivityWarningEmail } from '../dist/inactivityWarning.js';
import { isInactivityEmailsEnabled } from '../dist/featureFlags.js';

test('builds the inactivity warning with the required sender, subject, BCC, and full-name greeting', () => {
  const email = buildInactivityWarningEmail(
    { email: 'user@example.com', firstName: 'Ada', lastName: 'Lovelace' },
    ['user@example.com'],
    'no-reply@example.com',
    'support@example.com'
  );

  assert.equal(email.from.name, 'Post-Award Manager');
  assert.equal(email.from.email, 'no-reply@example.com');
  assert.equal(email.subject, 'Post-Award Manager (PAM) Account Deactivation in 15 Days');
  assert.deepEqual(email.bcc, ['support@example.com']);
  assert.match(email.text, /Hello Ada Lovelace,/);
  assert.match(email.html, /Hello Ada Lovelace,/);
});

test('inactivity emails are enabled only when the feature switch is true', () => {
  assert.equal(isInactivityEmailsEnabled({ PAM_FEATURE_INACTIVITYEMAILS: 'true' }), true);
  assert.equal(isInactivityEmailsEnabled({ PAM_FEATURE_INACTIVITYEMAILS: ' TRUE ' }), true);
  assert.equal(isInactivityEmailsEnabled({ PAM_FEATURE_INACTIVITYEMAILS: 'false' }), false);
  assert.equal(isInactivityEmailsEnabled({}), false);
});
