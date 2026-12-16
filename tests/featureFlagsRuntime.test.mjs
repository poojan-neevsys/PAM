import test from 'node:test';
import assert from 'node:assert/strict';
import { isTestModeEnabled, isTestModeOn } from '../src/featureFlags.ts';

test('test mode setting is enabled only by a trimmed, case-insensitive true value', () => {
  assert.equal(isTestModeEnabled({}), false);
  assert.equal(isTestModeEnabled({ PAM_TEST_MODE: 'false' }), false);
  assert.equal(isTestModeEnabled({ PAM_TEST_MODE: ' TRUE ' }), true);
});

test('test mode setting turns test mode on in production and cannot disable the non-production safety mode', () => {
  assert.equal(isTestModeOn({ PAM_TEST_MODE: 'true', PAM_DEPLOYMENT_ENVIRONMENT: 'production' }), true);
  assert.equal(isTestModeOn({ PAM_TEST_MODE: 'false', PAM_DEPLOYMENT_ENVIRONMENT: 'production' }), false);
  assert.equal(isTestModeOn({ PAM_TEST_MODE: 'false', PAM_DEPLOYMENT_ENVIRONMENT: 'development' }), true);
});
