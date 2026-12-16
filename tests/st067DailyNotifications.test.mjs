import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailyNotificationEmail,
  nextBusinessDay,
  notificationRecipients,
} from '../dist/mpaDailyNotifications.js';

const settings = {
  deadLetterMailbox: 'dead-letter@example.com',
  supportMailbox: 'support@example.com',
  noReplyAddress: 'no-reply@example.com',
  decisionAddress: 'decisions@example.com',
  baseUrl: 'https://pam.example.com',
  testMode: false,
  testRecipients: [],
};

test('Friday pending email lists its requests and recipients and says Monday', () => {
  assert.equal(nextBusinessDay('2026-01-02'), '2026-01-05');

  const rows = [
    { id: 1, ref: 'PA-00000001-20260102', status: 'Open', dueAt: '2026-01-05T14:00:00Z', assigned: 'owner@example.com', documentNumber: null, overdueNotifiedAt: null },
    { id: 2, ref: 'PA-00000002-20260102', status: 'Needs Routing', dueAt: '2026-01-05T15:00:00Z', assigned: null, documentNumber: null, overdueNotifiedAt: null },
  ];
  const to = notificationRecipients(rows, settings);
  const email = buildDailyNotificationEmail('pending', rows, to, settings, 'Monday');

  assert.deepEqual(to, ['owner@example.com', 'dead-letter@example.com']);
  assert.match(email.text, /Monday/);
  assert.match(email.text, /PA-00000001-20260102/);
  assert.match(email.text, /PA-00000002-20260102/);
  assert.deepEqual(email.to, to);
});

test('overdue email lists the selected requests and their recipients', () => {
  const rows = [
    { id: 3, ref: 'PA-00000003-20260102', status: 'Open', dueAt: '2026-01-01T14:00:00Z', assigned: 'owner@example.com', documentNumber: 'DOC-3', overdueNotifiedAt: null },
  ];
  const to = notificationRecipients(rows, settings);
  const email = buildDailyNotificationEmail('overdue', rows, to, settings, 'Tomorrow');

  assert.deepEqual(to, ['owner@example.com']);
  assert.match(email.text, /PA-00000003-20260102/);
  assert.match(email.text, /DOC-3/);
  assert.deepEqual(email.to, to);
});
