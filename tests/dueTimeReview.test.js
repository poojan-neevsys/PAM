const { test } = require('node:test');
const assert = require('node:assert/strict');
const { calculateDueTime } = require('../dist/mpaRouting.js');

test('calculates due times for 20 weekday, weekend, cutoff, and DST cases', () => {
  const cases = [
    // Thursday receipts before, at, and after 8 PM Eastern.
    ['Thursday 5 PM EST', '2020-11-19T22:00:00.000Z', '2020-11-25T01:00:00.000Z'],
    ['Thursday 7 PM EST', '2020-11-20T00:00:00.000Z', '2020-11-25T01:00:00.000Z'],
    ['Thursday exactly 8 PM EST', '2020-11-20T01:00:00.000Z', '2020-11-26T01:00:00.000Z'],
    ['Thursday 8:01 PM EST', '2020-11-20T01:01:00.000Z', '2020-11-26T01:00:00.000Z'],
    // Friday and weekend receipts.
    ['Friday 7 PM EST', '2020-11-21T00:00:00.000Z', '2020-11-26T01:00:00.000Z'],
    ['Friday exactly 8 PM EST', '2020-11-21T01:00:00.000Z', '2020-11-27T01:00:00.000Z'],
    ['Saturday noon EST', '2020-11-21T17:00:00.000Z', '2020-11-26T01:00:00.000Z'],
    ['Saturday 9 PM EST', '2020-11-22T02:00:00.000Z', '2020-11-27T01:00:00.000Z'],
    ['Sunday noon EST', '2020-11-22T17:00:00.000Z', '2020-11-26T01:00:00.000Z'],
    // Weekday boundaries through the following week.
    ['Monday 7 PM EST', '2020-11-24T00:00:00.000Z', '2020-11-27T01:00:00.000Z'],
    ['Monday exactly 8 PM EST', '2020-11-24T01:00:00.000Z', '2020-11-28T01:00:00.000Z'],
    ['Tuesday 7 PM EST', '2020-11-25T00:00:00.000Z', '2020-11-28T01:00:00.000Z'],
    // At 8 PM: 4 business days (Wed, Thu, Fri, Mon); before 8 PM: 3 (Thu, Fri, Mon). Both are due Mon 11/30 8 PM ET.
    // Holidays (Thanksgiving 11/26) are not skipped: open decision D-003, see mpaRouting.ts.
    ['Tuesday exactly 8 PM EST', '2020-11-25T01:00:00.000Z', '2020-12-01T01:00:00.000Z'],
    ['Wednesday 7:59 PM EST', '2020-11-26T00:59:00.000Z', '2020-12-01T01:00:00.000Z'],
    ['Wednesday exactly 8 PM EST', '2020-11-26T01:00:00.000Z', '2020-12-02T01:00:00.000Z'],
    ['Thursday 7:59 PM EST', '2020-11-27T00:59:00.000Z', '2020-12-02T01:00:00.000Z'],
    ['Thursday exactly 8 PM EST', '2020-11-27T01:00:00.000Z', '2020-12-03T01:00:00.000Z'],
    // Spring-forward and fall-back transitions.
    ['Friday before spring-forward', '2020-03-07T00:00:00.000Z', '2020-03-12T00:00:00.000Z'],
    ['Sunday before spring-forward transition', '2020-03-08T06:30:00.000Z', '2020-03-12T00:00:00.000Z'],
    ['Friday before fall-back', '2020-10-30T23:00:00.000Z', '2020-11-05T01:00:00.000Z'],
  ];

  assert.equal(cases.length, 20);
  for (const [label, receivedAt, expectedDueAt] of cases) {
    assert.equal(calculateDueTime(new Date(receivedAt)).toISOString(), expectedDueAt, label);
  }
});
