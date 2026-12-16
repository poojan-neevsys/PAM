import test from 'node:test';
import assert from 'node:assert/strict';
import { testModeStartupError } from '../src/featureFlags.ts';

test('production permits startup when test mode is off', () => {
  assert.equal(
    testModeStartupError({ PAM_DEPLOYMENT_ENVIRONMENT: ' production ', PAM_TEST_MODE: 'false' }),
    null
  );
});

test('non-production refuses startup when test mode is off', () => {
  assert.notEqual(
    testModeStartupError({ PAM_DEPLOYMENT_ENVIRONMENT: 'development', PAM_TEST_MODE: 'false' }),
    null
  );
});

test('non-production permits startup when test mode is on', () => {
  assert.equal(
    testModeStartupError({ PAM_DEPLOYMENT_ENVIRONMENT: 'development', PAM_TEST_MODE: ' TRUE ' }),
    null
  );
});
