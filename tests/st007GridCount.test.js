const test = require('node:test');
const assert = require('node:assert/strict');
const { formatCount } = require('../dist/Pager.js');

test('formatCount formats item counts with thousands separators', () => {
  assert.equal(formatCount(0), '0');
  assert.equal(formatCount(999), '999');
  assert.equal(formatCount(23893), '23,893');
});
