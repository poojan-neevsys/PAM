import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { isNightlyJobCode } = require('../dist/nightlyChain.js');

test('isNightlyJobCode accepts a nightly chain job and rejects an unknown code', () => {
  assert.equal(isNightlyJobCode('REFERENCE_DATA'), true);
  assert.equal(isNightlyJobCode('NOT_A_NIGHTLY_JOB'), false);
});
