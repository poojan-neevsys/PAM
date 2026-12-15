import test from 'node:test';
import assert from 'node:assert/strict';
import { zonedDate } from '../src/alertMetricsSnapshot.ts';

test('zonedDate uses the Eastern calendar day across the UTC date boundary', () => {
  assert.equal(zonedDate(new Date('2025-01-01T02:00:00.000Z')), '2024-12-31');
  assert.equal(zonedDate(new Date('2025-01-01T05:00:00.000Z')), '2025-01-01');
});
