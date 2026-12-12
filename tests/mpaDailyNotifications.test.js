const test = require('node:test');
const assert = require('node:assert/strict');
const {
  nextBusinessDay,
  previousBusinessDay,
  dayWindow,
  buildDailyNotificationEmail,
} = require('../dist/mpaDailyNotifications.js');

test('business-day helpers skip weekends in both directions', () => {
  assert.equal(nextBusinessDay('2025-01-03'), '2025-01-06'); // Friday to Monday
  assert.equal(nextBusinessDay('2025-01-04'), '2025-01-06'); // Saturday to Monday
  assert.equal(previousBusinessDay('2025-01-06'), '2025-01-03'); // Monday to Friday
});

test('Eastern day windows account for daylight-saving transitions', () => {
  const springForward = dayWindow('2025-03-09');
  const fallBack = dayWindow('2025-11-02');
  assert.equal(springForward.end - springForward.start, 23 * 60 * 60 * 1000);
  assert.equal(fallBack.end - fallBack.start, 25 * 60 * 60 * 1000);
});

test('pending email includes the request link, required action, and due time', () => {
  const email = buildDailyNotificationEmail(
    'pending',
    [{ id: 1, ref: 'REQ-123', status: 'Needs Routing', dueAt: '2025-01-06T14:25:00.000Z', assigned: null, documentNumber: null, overdueNotifiedAt: null }],
    ['owner@example.com', 'dead-letter@example.com'],
    { noReplyAddress: 'noreply@example.com', baseUrl: 'https://pam.example' },
    'Monday'
  );

  assert.equal(email.subject, 'Notification - Payment Request(s) Pending Action');
  assert.deepEqual(email.to, ['owner@example.com', 'dead-letter@example.com']);
  assert.match(email.html, /<a href="https:\/\/pam\.example\/payment-requests\/REQ-123">REQ-123<\/a>/);
  assert.match(email.html, /Update Routing Information/);
  assert.match(email.html, /Due Time/);
  assert.match(email.html, /Monday/);
});

test('overdue email displays Unavailable for a missing document number', () => {
  const email = buildDailyNotificationEmail(
    'overdue',
    [{ id: 2, ref: 'REQ-456', status: 'Open', dueAt: '2025-01-03T14:25:00.000Z', assigned: 'owner@example.com', documentNumber: null, overdueNotifiedAt: null }],
    ['owner@example.com'],
    { noReplyAddress: 'noreply@example.com', baseUrl: 'https://pam.example' },
    'Tomorrow'
  );

  assert.equal(email.subject, 'Notification - Payment Request(s) Overdue');
  assert.match(email.html, /Document Number/);
  assert.match(email.html, /Unavailable/);
  assert.match(email.html, /Payment Approval Decision/);
});
