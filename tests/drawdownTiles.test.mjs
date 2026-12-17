import assert from 'node:assert/strict';
import { test } from 'node:test';

// The built module (npm run build), so the test needs no bundler.
async function loadDrawdownAlerts() {
  return import('../dist/drawdownAlerts.js');
}

test('drawdownTiles returns separate counts for each alert in display order', async () => {
  const { drawdownTiles } = await loadDrawdownAlerts();
  const rows = [
    { alerts: ['No Drawdown 90 Days'] },
    { alerts: ['No Drawdown 90 Days'] },
    { alerts: ['No Drawdown 120 Days'] },
    { alerts: ['No Drawdown 180+ Days'] },
    { alerts: ['Full Drawdown 120 Days'] },
  ];

  const tiles = drawdownTiles(rows, [], () => []);

  assert.deepEqual(
    tiles.map(({ key, label, count }) => ({ key, label, count })),
    [
      { key: 'activeGrants', label: 'Total Active Grants with Drawdown Alerts', count: 0 },
      { key: 'noDrawdown90', label: 'No Drawdowns in First 90 Days', count: 2 },
      { key: 'noDrawdown120', label: 'No Drawdowns in First 120 Days', count: 1 },
      { key: 'noDrawdown180', label: 'No Drawdowns in First 180 Days', count: 1 },
      { key: 'fullDrawdown120', label: 'Full Drawdowns in First 120 Days', count: 1 },
    ],
  );
});
