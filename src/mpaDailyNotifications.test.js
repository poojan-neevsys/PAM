import test from 'node:test';
import assert from 'node:assert/strict';
import { notificationRecipients } from '../dist/mpaDailyNotifications.js';

test('notificationRecipients routes owners and the needs-routing mailbox only to test recipients', () => {
  const settings = {
    deadLetterMailbox: 'dead-letter@example.com',
    supportMailbox: 'support@example.com',
    noReplyAddress: 'no-reply@example.com',
    decisionAddress: 'decisions@example.com',
    baseUrl: 'https://pam.example.com',
    testMode: true,
    testRecipients: ['test-one@example.com', 'test-two@example.com'],
  };
  const rows = [
    { id: 1, ref: 'PA-00000001-20260101', status: 'Open', dueAt: '2026-01-01T00:00:00Z', assigned: 'owner@example.com', documentNumber: 'D1', overdueNotifiedAt: null },
    { id: 2, ref: 'PA-00000002-20260101', status: 'Needs Routing', dueAt: '2026-01-01T00:00:00Z', assigned: null, documentNumber: null, overdueNotifiedAt: null },
  ];

  assert.deepEqual(notificationRecipients(rows, settings), ['test-one@example.com', 'test-two@example.com']);
});
