import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDailyNotificationEmail } from '../dist/mpaDailyNotifications.js';

const settings = { noReplyAddress: 'noreply@example.test', baseUrl: 'https://example.test' };
const headers = [
  'Payment Request ID',
  'Request Status',
  'Document Number',
  'Grant Program (Acronym)',
  'Required Action',
  'Due Date',
  'Recipient Name',
  'Assigned GMO',
];

function row(overrides = {}) {
  return {
    id: 1,
    ref: 'PR-1',
    status: 'Open',
    dueAt: '2026-12-16T20:00:00-05:00',
    assigned: 'owner@example.test',
    documentNumber: 'DOC-1',
    overdueNotifiedAt: null,
    grantProgram: 'GP',
    recipient: 'Recipient',
    gmo: 'gmo@example.test',
    ...overrides,
  };
}

function htmlHeaders(html) {
  return [...html.matchAll(/<th\b[^>]*>(.*?)<\/th>/g)].map((match) => match[1].replace(/<[^>]*>/g, ''));
}

test('AC1: pending and overdue emails use the requested table headers in order', () => {
  for (const kind of ['pending', 'overdue']) {
    const email = buildDailyNotificationEmail(kind, [row()], ['owner@example.test'], settings, 'Tomorrow');
    assert.deepEqual(htmlHeaders(email.html), headers);
    assert.ok(email.text.includes(headers.join(' | ')));
  }
});

test('AC2: empty table values and an unreadable due date display Unavailable', () => {
  const email = buildDailyNotificationEmail(
    'pending',
    [row({ ref: ' ', status: ' ', dueAt: '', documentNumber: null, grantProgram: ' ', recipient: '', gmo: '' })],
    ['owner@example.test'],
    settings,
    'Tomorrow'
  );
  const tbody = email.html.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? '';
  const plainRow = tbody.replace(/<[^>]*>/g, '');
  assert.equal((plainRow.match(/Unavailable/g) ?? []).length, 7);
  assert.ok(plainRow.includes('Payment Approval Decision'));
});

test('AC3: two requests appear as two rows in one generated email', () => {
  const email = buildDailyNotificationEmail(
    'overdue',
    [row(), row({ id: 2, ref: 'PR-2', documentNumber: 'DOC-2' })],
    ['owner@example.test'],
    settings,
    'Tomorrow'
  );
  assert.equal((email.html.match(/<tbody>/g) ?? []).length, 1);
  const tbody = email.html.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? '';
  assert.equal((tbody.match(/<tr\b/g) ?? []).length, 2);
});
