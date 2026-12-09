import test from 'node:test';
import assert from 'node:assert/strict';
import { isUpstreamWritebackEnabled } from '../src/featureFlags.ts';

test('upstream writeback is disabled unless explicitly enabled', () => {
  assert.equal(isUpstreamWritebackEnabled({}), false);
  assert.equal(isUpstreamWritebackEnabled({ PAM_FEATURE_UPSTREAMWRITEBACK: 'false' }), false);
  assert.equal(isUpstreamWritebackEnabled({ PAM_FEATURE_UPSTREAMWRITEBACK: 'true' }), true);
});
