import test from 'node:test';
import assert from 'node:assert/strict';
import { isMpaProcessingEnabled } from '../src/featureFlags.ts';

test('MPA processing is disabled unless explicitly enabled', () => {
  assert.equal(isMpaProcessingEnabled({}), false);
  assert.equal(isMpaProcessingEnabled({ PAM_MPA_PROCESSING: 'false' }), false);
});

test('MPA processing accepts a trimmed, case-insensitive true value', () => {
  assert.equal(isMpaProcessingEnabled({ PAM_MPA_PROCESSING: '  TRUE  ' }), true);
});
