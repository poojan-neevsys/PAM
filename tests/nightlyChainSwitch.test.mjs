import test from 'node:test';
import assert from 'node:assert/strict';
import { isJobSwitchedOn } from '../dist/nightlyChain.js';

test('jobs are switched on when no disabled codes are configured', () => {
  assert.equal(isJobSwitchedOn('HISTORY', {}), true);
  assert.equal(isJobSwitchedOn('HISTORY', { PAM_JOB_DISABLED: '' }), true);
});

test('a listed job code is switched off, allowing comma-separated and whitespace-padded entries', () => {
  assert.equal(isJobSwitchedOn('HISTORY', { PAM_JOB_DISABLED: 'USAGE_CAPTURE, HISTORY ' }), false);
  assert.equal(isJobSwitchedOn('ALERT_REFRESH', { PAM_JOB_DISABLED: 'USAGE_CAPTURE, HISTORY ' }), true);
});
