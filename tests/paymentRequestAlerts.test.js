import test from 'node:test';
import assert from 'node:assert/strict';
import { paymentRequestAlertTags, paymentRequestAlertList, PMT_REQ_TAGS } from '../src/paymentRequestAlerts.ts';

const now = new Date('2024-01-08T12:00:00.000Z');

test('classifies overdue, due-soon, and pending requests at the stated boundaries', () => {
  assert.deepEqual(
    paymentRequestAlertTags({ status: 'Open', decision: '', dueAt: '2024-01-08T11:59:00.000Z' }, now),
    [PMT_REQ_TAGS.overdue]
  );
  assert.deepEqual(
    paymentRequestAlertTags({ status: 'Open', decision: '', dueAt: '2024-01-09T11:59:00.000Z' }, now),
    [PMT_REQ_TAGS.dueSoon]
  );
  assert.deepEqual(
    paymentRequestAlertTags({ status: 'Open', decision: '', dueAt: '2024-01-09T12:00:00.000Z' }, now),
    [PMT_REQ_TAGS.pending]
  );
  assert.deepEqual(
    paymentRequestAlertTags({ status: 'Open', decision: '', dueAt: '2024-01-10T12:00:00.000Z' }, now),
    [PMT_REQ_TAGS.pending]
  );
});

test('uses the next business day when the current day is Friday', () => {
  const friday = new Date('2024-01-12T12:00:00.000Z');
  assert.deepEqual(
    paymentRequestAlertTags({ status: 'Open', decision: '', dueAt: '2024-01-15T11:59:00.000Z' }, friday),
    [PMT_REQ_TAGS.dueSoon]
  );
  assert.deepEqual(
    paymentRequestAlertTags({ status: 'Open', decision: '', dueAt: '2024-01-15T12:00:00.000Z' }, friday),
    [PMT_REQ_TAGS.pending]
  );
});

test('combines Needs Routing with exactly one time-based tag', () => {
  assert.deepEqual(
    paymentRequestAlertTags({ status: 'Needs Routing', decision: '', dueAt: '2024-01-09T11:59:00.000Z' }, now),
    [PMT_REQ_TAGS.needsRouting, PMT_REQ_TAGS.dueSoon]
  );
  assert.deepEqual(
    paymentRequestAlertTags({ status: 'Needs Routing', decision: '', dueAt: '2024-01-08T11:59:00.000Z' }, now),
    [PMT_REQ_TAGS.needsRouting, PMT_REQ_TAGS.overdue]
  );
});

test('does not tag a decided request and preserves existing alerts in the display list', () => {
  assert.deepEqual(
    paymentRequestAlertTags({ status: 'Open', decision: 'Approved', dueAt: '2024-01-08T11:00:00.000Z' }, now),
    []
  );
  assert.deepEqual(
    paymentRequestAlertList({ alert: 'Existing alert', alertTags: [PMT_REQ_TAGS.pending] }),
    ['Existing alert', PMT_REQ_TAGS.pending]
  );
});
