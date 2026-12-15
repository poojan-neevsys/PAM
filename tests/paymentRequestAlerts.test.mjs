import test from 'node:test';
import assert from 'node:assert/strict';
import { paymentRequestAlertTags, PMT_REQ_TAGS } from '../src/paymentRequestAlerts.ts';

const now = new Date('2026-06-08T12:00:00.000Z');

test('payment request alert tags are calculated from status and due time at request time', () => {
  const request = { status: 'Open', decision: '', dueAt: '2026-06-08T13:00:00.000Z' };

  assert.deepEqual(paymentRequestAlertTags(request, now), [PMT_REQ_TAGS.dueSoon]);
  assert.deepEqual(paymentRequestAlertTags(request, new Date('2026-06-08T14:00:00.000Z')), [PMT_REQ_TAGS.overdue]);
});

test('needs-routing requests can carry a time-based tag, while decided requests carry none', () => {
  assert.deepEqual(
    paymentRequestAlertTags(
      { status: 'Needs Routing', decision: '', dueAt: '2026-06-08T13:00:00.000Z' },
      now
    ),
    [PMT_REQ_TAGS.needsRouting, PMT_REQ_TAGS.dueSoon]
  );
  assert.deepEqual(
    paymentRequestAlertTags(
      { status: 'Approved', decision: '', dueAt: '2026-06-08T13:00:00.000Z' },
      now
    ),
    []
  );
});
