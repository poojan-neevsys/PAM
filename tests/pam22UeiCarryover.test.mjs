import test from 'node:test';
import assert from 'node:assert/strict';
import { grantMetricTiles } from '../dist/grantMetricTiles.js';
import { carryoverTile } from '../dist/carryoverAlerts.js';
import { ueiAlertFor } from '../dist/recipientAlerts.js';
import { ueiAlertForExpiry } from '../dist/nightlyAlertRefresh/uei.js';

test('a grant with only UEI Exp 60 Days is counted in Grants with UEI Alerts', () => {
  const result = grantMetricTiles(
    [7],
    [{ grantId: 7, alert: 'UEI Exp 60 Days', since: '2025-01-01' }]
  );
  assert.equal(result.alerts.find((tile) => tile.key === 'uei')?.today, 1);
});

test('Carryover has no earlier trend count when no count was saved', () => {
  const result = carryoverTile([], new Map());
  assert.equal(result.earlier, null);
});

test('UEI expiration day is expired and tomorrow is in the 30-day window in both classifications', () => {
  assert.equal(ueiAlertFor(0), 'UEI Expired');
  assert.equal(ueiAlertFor(1), 'UEI Exp 30 Days');
  assert.equal(ueiAlertForExpiry('2025-10-22', '2025-10-22'), 'UEI Expired');
  assert.equal(ueiAlertForExpiry('2025-10-23', '2025-10-22'), 'UEI Exp 30 Days');
});
