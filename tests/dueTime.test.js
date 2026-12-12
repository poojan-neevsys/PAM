const { test } = require('node:test');
const assert = require('node:assert/strict');
const { calculateDueTime } = require('../dist/mpaRouting.js');

test('calculates the third business day at 8 PM ET for a Thursday 5 PM receipt', () => {
  const due = calculateDueTime(new Date('2020-11-19T22:00:00.000Z'));
  assert.equal(due.toISOString(), '2020-11-25T01:00:00.000Z');
});

test('calculates the fourth business day at 8 PM ET for a Thursday 9 PM receipt', () => {
  const due = calculateDueTime(new Date('2020-11-20T02:00:00.000Z'));
  assert.equal(due.toISOString(), '2020-11-26T01:00:00.000Z');
});

test('treats exactly 8 PM ET as at or after the cutoff', () => {
  const due = calculateDueTime(new Date('2020-11-20T01:00:00.000Z'));
  assert.equal(due.toISOString(), '2020-11-26T01:00:00.000Z');
});

test('skips weekends and returns 8 PM ET across the daylight-saving transition', () => {
  // Friday 7 PM EST; the third business day is Wednesday, when Eastern time is EDT.
  const due = calculateDueTime(new Date('2020-03-07T00:00:00.000Z'));
  assert.equal(due.toISOString(), '2020-03-12T00:00:00.000Z');
});
