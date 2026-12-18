import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDailyNotificationEmail,
  dayWindow,
  groupRowsByOwner,
  nextBusinessDay,
} from '../dist/mpaDailyNotifications.js';

const settings = {
  noReplyAddress: 'no-reply@example.com',
  baseUrl: 'https://pam.example.com',
  deadLetterMailbox: '',
};

function row(ref, assigned, overrides = {}) {
  return {
    id: 1,
    ref,
    status: 'Open',
    dueAt: '2026-12-16T20:00:00.000Z',
    assigned,
    documentNumber: 'DOC-123',
    overdueNotifiedAt: null,
    grantProgram: 'Program A',
    recipient: 'Recipient A',
    ...overrides,
  };
}

test('groups requests by assigned owner and gives each owner only their requests', () => {
  const groups = groupRowsByOwner(
    [
      row('PR-1', 'alice@example.com, bob@example.com'),
      row('PR-2', 'ALICE@example.com'),
      row('PR-3', 'carol@example.com'),
    ],
    settings
  );

  assert.deepEqual(
    groups.map((group) => ({ owner: group.owner, refs: group.rows.map((item) => item.ref) })),
    [
      { owner: 'alice@example.com', refs: ['PR-1', 'PR-2'] },
      { owner: 'bob@example.com', refs: ['PR-1'] },
      { owner: 'carol@example.com', refs: ['PR-3'] },
    ]
  );
  assert.deepEqual(groupRowsByOwner([], settings), []);
});

test('overdue email has the required subject, wording, columns, links, and sign-off', () => {
  const email = buildDailyNotificationEmail(
    'overdue',
    [row('PR-1', 'owner@example.com')],
    ['owner@example.com'],
    settings,
    'Tomorrow'
  );

  assert.equal(email.from.email, 'no-reply@example.com');
  assert.equal(email.subject, 'Notification - Payment Request(s) Overdue');
  assert.match(
    email.text,
    /The following Payment Requests were pending decision, but are now overdue, as three \(3\) business days have elapsed since the requests were received\. You are assigned to one or more of the following Payment Requests\. Please review and follow up with the Requestor to resubmit if necessary\. No further notifications will be sent regarding these requests\./
  );
  for (const heading of [
    'Payment Request ID',
    'Request Status',
    'Required Action',
    'Due Time',
    'Document Number',
    'Grant Program',
    'Recipient Name',
    'Assigned GMO',
  ]) {
    assert.ok(email.html.includes(`<th>${heading}</th>`), `missing column ${heading}`);
  }
  assert.ok(email.html.includes('href="https://pam.example.com/payment-requests/PR-1"'));
  assert.ok(email.html.includes('href="mailto:owner@example.com"'));
  assert.ok(email.text.includes('Thank you,\nPAM Support Team'));
});

test('next business day handles Friday and Saturday, and Eastern day windows follow DST offsets', () => {
  assert.equal(nextBusinessDay('2026-12-18'), '2026-12-21');
  assert.equal(nextBusinessDay('2026-12-19'), '2026-12-21');

  const daylightWindow = dayWindow('2026-03-08');
  assert.equal(new Date(daylightWindow.start).toISOString(), '2026-03-08T05:00:00.000Z');
  assert.equal(new Date(daylightWindow.end).toISOString(), '2026-03-09T04:00:00.000Z');

  const standardWindow = dayWindow('2026-01-12');
  assert.equal(new Date(standardWindow.start).toISOString(), '2026-01-12T05:00:00.000Z');
  assert.equal(new Date(standardWindow.end).toISOString(), '2026-01-13T05:00:00.000Z');
});
