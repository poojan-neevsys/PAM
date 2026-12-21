import test from 'node:test';
import assert from 'node:assert/strict';
import { JOB_ENABLED_SETTINGS, LEGACY_SETTING_KEYS, SETTINGS, settingsPage } from '../dist/settings.js';

const requiredKeys = [
  'pam.mpa.processing',
  'pam.mpa.acceptingEmails',
  'pam.mpa.testMode',
  'pam.mpa.testRecipients',
  'pam.mpa.intakeAddress',
  'pam.mpa.decisionAddress',
  'pam.mpa.deadLetterMailbox',
  'pam.mpa.allowedSenderDomains',
  'pam.mpa.inbox.allowedDomain',
  'pam.mpa.dueHourET',
  'pam.mpa.businessDaysToDue',
  'pam.mpa.excludeHolidays',
  'pam.mpa.reminderTime',
  'pam.mpa.reminderWindowHours',
  'pam.mpa.queueRefreshSeconds',
  'pam.email.testMode',
  'pam.email.bcc',
  'pam.email.noReply',
  'pam.support.mailbox',
  'pam.email.batchSize',
  'pam.email.waitMinutes',
  'pam.email.subjectCharCutoff',
  'pam.feature.contactEdit',
  'pam.feature.assignmentEdit',
  'pam.feature.upstreamWriteback',
  'pam.writeback.retryLimit',
  'pam.feature.inactivityEmails',
  'pam.accounts.warningDays',
  'pam.accounts.disableDays',
  'pam.metrics.capture',
  'pam.metrics.trendDays',
  'pam.metrics.trendDays.uei',
  'pam.reports.trendMonths',
  'pam.grid.maxLoadMore',
  'pam.export.maxRows',
  'pam.history.excludedGrantEvents',
  'pam.history.excludedRecipientEvents',
  'pam.sync.batchSize',
  'pam.sync.retryLimit',
  'pam.sync.waitMinutes',
  'pam.quickLinks',
];

test('Admin settings expose every required key with a default value', () => {
  const definitions = new Map(SETTINGS.map((setting) => [setting.key, setting]));
  const page = settingsPage({}, {});
  for (const key of requiredKeys) {
    const setting = definitions.get(key);
    assert.ok(setting, `missing setting definition: ${key}`);
    assert.equal(typeof setting.current({}), 'string', `missing default value: ${key}`);
    assert.ok(page.includes(key), `setting is not listed: ${key}`);
  }
  for (const job of JOB_ENABLED_SETTINGS) {
    assert.ok(page.includes(job.key), `job setting is not listed: ${job.key}`);
    assert.match(page, /Default: on/);
  }
});

test('renamed settings use Appian keys while legacy keys map to the new names', () => {
  const keys = new Set(SETTINGS.map((setting) => setting.key));
  assert.ok(keys.has('pam.metrics.capture'));
  assert.ok(keys.has('pam.mpa.testRecipients'));
  assert.ok(keys.has('pam.email.testMode'));
  assert.equal(keys.has('pam.feature.usageCapture'), false);
  assert.equal(keys.has('pam.email.testAdmins'), false);
  assert.equal(keys.has('pam.mode.test'), false);
  assert.equal(LEGACY_SETTING_KEYS['pam.feature.usageCapture'], 'pam.metrics.capture');
  assert.equal(LEGACY_SETTING_KEYS['pam.email.testAdmins'], 'pam.mpa.testRecipients');
  assert.equal(LEGACY_SETTING_KEYS['pam.mode.test'], 'pam.email.testMode');
});
