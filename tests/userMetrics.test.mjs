import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUserMetricsTab } from '../dist/userMetrics.js';

test('User Metrics defaults to the account metrics tab and accepts each available tab', () => {
  assert.equal(parseUserMetricsTab(null), 'metrics');
  assert.equal(parseUserMetricsTab('accounts'), 'accounts');
  assert.equal(parseUserMetricsTab('metrics'), 'metrics');
  assert.equal(parseUserMetricsTab('activity'), 'activity');
  assert.equal(parseUserMetricsTab('logins'), 'logins');
  assert.equal(parseUserMetricsTab('unknown'), 'metrics');
});
