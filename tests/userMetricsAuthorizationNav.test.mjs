import test from 'node:test';
import assert from 'node:assert/strict';
import { setNavContextSource, topNav, USER_METRICS_GROUPS, ADMINISTRATOR_GROUP } from '../dist/layout.js';

function navFor(groups) {
  setNavContextSource(() => ({ path: '/user-metrics', userName: '', groups }));
  try {
    return topNav('/user-metrics');
  } finally {
    setNavContextSource(() => undefined);
  }
}

test('User Metrics is configured for administrators and shown in their navigation', () => {
  assert.deepEqual(USER_METRICS_GROUPS, [ADMINISTRATOR_GROUP]);
  assert.match(navFor(['ADMINISTRATORS']), /href="\/user-metrics"[^>]*>User Metrics<\/a>/);
});

test('User Metrics is absent from navigation for users outside administrators', () => {
  assert.doesNotMatch(navFor(['OGM_TECH_USERS']), /href="\/user-metrics"/);
  assert.doesNotMatch(navFor([]), /href="\/user-metrics"/);
});
