import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { percentOver30Days } = require('../dist/alertCards.js');

const today = new Date('2025-03-31T12:00:00.000Z');
const family = ['Drawdown 90 Days', 'Drawdown 120 Days'];

test('percentOver30Days counts an alert only when it has been active more than 30 calendar days', () => {
  const items = [
    { alerts: ['Drawdown 90 Days'], alertSince: { 'Drawdown 90 Days': '2025-03-01' } },
    { alerts: ['Drawdown 120 Days'], alertSince: { 'Drawdown 120 Days': '2025-02-28' } },
  ];

  assert.equal(percentOver30Days(items, family, today), 50);
});

test('percentOver30Days returns zero for no alerted items and ignores dates for unrelated alerts', () => {
  assert.equal(percentOver30Days([], family, today), 0);
  assert.equal(
    percentOver30Days(
      [{ alerts: ['Other alert'], alertSince: { 'Other alert': '2025-01-01' } }],
      family,
      today
    ),
    0
  );
});
