import test from 'node:test';
import assert from 'node:assert/strict';
import { emailTestRecipientsRaw, isEmailTestModeOn } from '../src/featureFlags.ts';

test('email test mode is on by default for both email types', () => {
  const production = { PAM_DEPLOYMENT_ENVIRONMENT: 'production' };
  assert.equal(isEmailTestModeOn('mpa', production), true);
  assert.equal(isEmailTestModeOn('user', production), true);
});

test('production can turn off each email type test mode explicitly', () => {
  const production = {
    PAM_DEPLOYMENT_ENVIRONMENT: 'production',
    PAM_MPA_TEST_MODE: 'false',
    PAM_EMAIL_TEST_MODE: 'false',
  };
  assert.equal(isEmailTestModeOn('mpa', production), false);
  assert.equal(isEmailTestModeOn('user', production), false);
});

test('MPA test recipients use the MPA list when set and otherwise fall back to the shared test list', () => {
  assert.equal(
    emailTestRecipientsRaw('mpa', { PAM_MPA_TEST_RECIPIENTS: 'mpa@example.test', PAM_EMAIL_ADMINS: 'admin@example.test' }),
    'mpa@example.test'
  );
  assert.equal(
    emailTestRecipientsRaw('mpa', { PAM_MPA_TEST_RECIPIENTS: '  ', PAM_EMAIL_ADMINS: 'admin@example.test' }),
    'admin@example.test'
  );
});
