import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reportFilterMatches } from '../src/reportGrid';

test('reportFilterMatches treats an empty selection as no restriction', () => {
  assert.equal(reportFilterMatches(['East'], []), true);
  assert.equal(reportFilterMatches([], []), true);
});

test('reportFilterMatches matches selected values case-insensitively and trims whitespace', () => {
  assert.equal(reportFilterMatches([' East '], ['east']), true);
  assert.equal(reportFilterMatches(['West'], [' east ', ' WEST ']), true);
  assert.equal(reportFilterMatches(['West'], ['East']), false);
});

test('reportFilterMatches ignores blank selections and does not match blank row values', () => {
  assert.equal(reportFilterMatches(['East'], ['  ']), true);
  assert.equal(reportFilterMatches(['  '], ['East']), false);
});
