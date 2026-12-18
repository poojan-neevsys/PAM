const assert = require('node:assert/strict');
const test = require('node:test');

const { formatEtDateTime } = require('../dist/PaymentRequestsQueue.js');

test('formats date-only values using the required queue date shape', () => {
  assert.equal(formatEtDateTime('2024-02-09'), '02/09/2024 12:00 AM ET');
});

test('formats timestamps across Eastern daylight-saving time', () => {
  assert.equal(formatEtDateTime('2024-07-15T16:05:00Z'), '07/15/2024 12:05 PM ET');
});

test('returns an empty string for an invalid date', () => {
  assert.equal(formatEtDateTime('not-a-date'), '');
});
