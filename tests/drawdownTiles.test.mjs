import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const entryPoint = fileURLToPath(new URL('../src/drawdownAlerts.ts', import.meta.url));

async function loadDrawdownAlerts() {
  const result = await build({
    entryPoints: [entryPoint],
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
  });
  const source = result.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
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
