import test from 'node:test';
import assert from 'node:assert/strict';
import { isContactEditEnabled } from '../src/featureFlags.ts';

test('contact edit is enabled only by the configuration setting', () => {
  assert.equal(isContactEditEnabled({ PAM_FEATURE_CONTACTEDIT: 'true' }), true);
  assert.equal(isContactEditEnabled({ PAM_FEATURE_CONTACTEDIT: ' TRUE ' }), true);
  assert.equal(isContactEditEnabled({ PAM_FEATURE_CONTACTEDIT: 'false' }), false);
  assert.equal(isContactEditEnabled({}), false);
});
