import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDisplayDate, formatDisplayDateTime, formatUsd } from '../src/displayFormat.ts';

test('formats a date value as M/D/YYYY', () => {
  assert.equal(formatDisplayDate('2024-01-05'), '1/5/2024');
});

test('formats a date-time in US Eastern time with ET', () => {
  assert.equal(formatDisplayDateTime('2024-01-15T15:05:00Z'), '1/15/2024 10:05 AM ET');
});

test('formats money as US dollars with separators and cents', () => {
  assert.equal(formatUsd(44000), '$44,000.00');
});
