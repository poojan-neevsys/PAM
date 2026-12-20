import test from 'node:test';
import assert from 'node:assert/strict';
import { DETAIL_TABS, parseDetailTab, formatSentDateTime } from '../dist/PaymentRequestDetail.js';

test('payment request detail tabs include Notes in the shared page-tab order', () => {
  assert.deepEqual(DETAIL_TABS.map((tab) => tab.label), [
    'Request Information',
    'Emails',
    'Notes',
    'History',
  ]);
  assert.equal(parseDetailTab('notes'), 'notes');
});

test('original email Sent date-time displays the Eastern zone abbreviation', () => {
  assert.match(formatSentDateTime('2024-01-15T15:05:00Z'), / EST$/);
  assert.equal(formatSentDateTime('not a date'), '');
});
