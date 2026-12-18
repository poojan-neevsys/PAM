import test from 'node:test';
import assert from 'node:assert/strict';
import { isSchedulerEnabled, nextDailyInstant } from '../dist/pamScheduler.js';

test('scheduler is enabled only when PAM_SCHEDULER is true', () => {
  assert.equal(isSchedulerEnabled({ PAM_SCHEDULER: 'true' }), true);
  assert.equal(isSchedulerEnabled({ PAM_SCHEDULER: ' TRUE ' }), true);
  assert.equal(isSchedulerEnabled({ PAM_SCHEDULER: 'false' }), false);
  assert.equal(isSchedulerEnabled({}), false);
});

test('next daily Eastern run is the next calendar day across spring daylight-saving change', () => {
  const now = new Date('2026-03-08T04:30:00.000Z'); // 11:30 PM EST on March 7
  assert.equal(nextDailyInstant(now, '23:00').toISOString(), '2026-03-09T03:00:00.000Z');
});

test('next daily Eastern run is the next calendar day across fall daylight-saving change', () => {
  const now = new Date('2026-11-02T04:30:00.000Z'); // 11:30 PM EST on November 1
  assert.equal(nextDailyInstant(now, '23:00').toISOString(), '2026-11-03T04:00:00.000Z');
});
