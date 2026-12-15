import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLOSEOUT_PERIOD_ALERT,
  CLOSEOUT_READY_ALERT,
  CLOSEOUT_TILES,
  PAST_DUE_CLOSEOUT_ALERT,
  closeoutAlertRows,
  closeoutTiles,
} from '../dist/closeoutAlerts.js';

function grant(overrides = {}) {
  return {
    id: 1,
    fain: 'FAIN-1',
    recipient: 'Recipient One',
    currentBudgetStart: '2026-01-01',
    currentBudgetEnd: '2026-12-31',
    projectPeriodStart: '2026-01-01',
    projectPeriodEnd: '2026-12-31',
    status: 'Active',
    people: { GMS: [], GMO: [], PO: [], PAO: [], AO: [], 'PI/PD': [] },
    ...overrides,
  };
}

test('closeoutAlertRows includes grants with closeout alerts and excludes other alerts', () => {
  const rows = closeoutAlertRows(
    [grant(), grant({ id: 2, fain: 'FAIN-2' })],
    new Map([
      [1, [CLOSEOUT_READY_ALERT, 'Unrelated alert']],
      [2, ['Unrelated alert']],
    ]),
    '2026-12-01',
  );

  assert.equal(rows.length, 1);
  assert.equal(rows[0].fain, 'FAIN-1');
  assert.deepEqual(rows[0].alerts, [CLOSEOUT_READY_ALERT]);
  assert.equal(rows[0].daysUntilEnd, 30);
});

test('closeoutTiles counts each alert type and its alerts active at the trend cutoff', () => {
  const alerts = [CLOSEOUT_READY_ALERT, CLOSEOUT_PERIOD_ALERT, PAST_DUE_CLOSEOUT_ALERT];
  const rows = alerts.map((alert, index) => ({ grantId: index + 1, alerts: [alert] }));
  const tiles = closeoutTiles(
    rows,
    [
      { grantId: 1, alert: CLOSEOUT_READY_ALERT, since: '2026-10-01' },
      { grantId: 2, alert: CLOSEOUT_PERIOD_ALERT, since: '2026-11-20' },
      { grantId: 3, alert: PAST_DUE_CLOSEOUT_ALERT, since: '2026-10-01' },
    ],
    '2026-12-01',
  );

  assert.deepEqual(tiles.map(({ label }) => label), CLOSEOUT_TILES.map(({ label }) => label));
  assert.deepEqual(tiles.map(({ today, earlier }) => [today, earlier]), [[1, 1], [1, 0], [1, 1]]);
});