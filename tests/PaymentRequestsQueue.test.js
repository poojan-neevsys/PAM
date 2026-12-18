const assert = require('node:assert/strict');
const test = require('node:test');

const { formatEtDateTime } = require('../dist/PaymentRequestsQueue.js');

test('formats instants in Eastern time with the required date and AM/PM shape', () => {
  assert.equal(formatEtDateTime('2024-01-15T17:05:00Z'), '01/15/2024 12:05 PM ET');
});

test('returns an empty string when a date is absent', () => {
  assert.equal(formatEtDateTime(''), '');
});
