import test from 'node:test';
import assert from 'node:assert/strict';
import { Module } from 'node:module';
import path from 'node:path';
import { buildSync } from 'esbuild';

const filename = path.resolve(process.cwd(), 'src/carryoverAlerts.ts');
const output = buildSync({
  entryPoints: [filename],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
}).outputFiles[0].text;
const loaded = new Module(filename);
loaded.filename = filename;
loaded.paths = Module._nodeModulePaths(path.dirname(filename));
loaded._compile(output, filename);
const { daysUntil, carryoverTotals, carryoverTile } = loaded.exports;

test('daysUntil calculates whole UTC days and returns null for missing dates', () => {
  assert.equal(daysUntil('2024-02-29', '2024-02-28'), 1);
  assert.equal(daysUntil('2024-02-27', '2024-02-28'), -1);
  assert.equal(daysUntil('', '2024-02-28'), null);
});

test('carryoverTotals sums amounts and calculates the percentage of authorized', () => {
  const rows = [
    { remaining: 30, authorized: 100 },
    { remaining: 10, authorized: 300 },
  ];
  assert.deepEqual(carryoverTotals(rows), { remaining: 40, authorized: 400, percent: 10 });
  assert.deepEqual(carryoverTotals([{ remaining: 0, authorized: 0 }]), {
    remaining: 0,
    authorized: 0,
    percent: null,
  });
});

test('carryoverTile counts current rows and deduplicates alerts active before the trend cutoff', () => {
  const rows = [{ grantId: 1 }, { grantId: 2 }];
  const alerts = [
    { grantId: 1, alert: 'Carryover Available', since: '2020-01-01' },
    { grantId: 1, alert: 'Carryover Available', since: '2020-01-01' },
    { grantId: 2, alert: 'Carryover Available', since: '2024-04-29' },
    { grantId: 3, alert: 'Carryover Available', since: '2020-01-01' },
  ];
  assert.deepEqual(carryoverTile(rows, alerts, '2024-04-30'), { today: 2, earlier: 1 });
});
