import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ContactStore } from '../dist/contactStore.js';
import { readLastJobRuns } from '../dist/nightlyChain.js';
import { isSchedulerEnabled, nextDailyInstant, refreshAlertsIfStale } from '../dist/pamScheduler.js';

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

test('after a restart the alerts are refreshed once when the last refresh was before today (Eastern)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pam-refresh-'));
  const path = join(dir, 'pam.db');
  try {
    new ContactStore(path).db.close();
    assert.equal(await refreshAlertsIfStale(path), true); // never refreshed
    assert.equal(await refreshAlertsIfStale(path), false); // refreshed today
    assert.equal(await refreshAlertsIfStale(path, new Date(Date.now() + 24 * 3600 * 1000)), true); // yesterday's refresh
    const run = readLastJobRuns(path).find((job) => job.code === 'ALERT_REFRESH').lastRun;
    assert.equal(run.success, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
