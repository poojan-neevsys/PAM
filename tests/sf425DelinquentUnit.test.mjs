import test from 'node:test';
import assert from 'node:assert/strict';
import { isSf425Delinquent14Days as isSf425Delinquent } from '../dist/nightlyAlertRefresh.js';

test('SF-425 is delinquent on the exact 14-day boundary and earlier', () => {
  assert.equal(isSf425Delinquent(null, '2025-01-01', '2025-01-15'), true);
  assert.equal(isSf425Delinquent(null, '2024-12-31', '2025-01-15'), true);
});

test('SF-425 is not delinquent when its due date is less than 14 days ago', () => {
  assert.equal(isSf425Delinquent(null, '2025-01-02', '2025-01-15'), false);
});

test('SF-425 with a submit date is not delinquent even when overdue by 14 days', () => {
  assert.equal(isSf425Delinquent('2025-01-10', '2025-01-01', '2025-01-15'), false);
});
