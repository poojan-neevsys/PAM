import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const source = await readFile(new URL('../src/metricTrends.ts', import.meta.url), 'utf8');
const javascript = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const { trendChartRange } = await import(`data:text/javascript;base64,${Buffer.from(javascript).toString('base64')}`);

test('report range starts two months before the current month and spans three months', () => {
  assert.deepEqual(trendChartRange('report', new Date('2026-12-15T12:00:00Z')), {
    start: '2026-10-01',
    months: 3,
  });
});

test('Management range starts five months before the current month and spans six months', () => {
  assert.deepEqual(trendChartRange('management', new Date('2026-12-15T12:00:00Z')), {
    start: '2026-07-01',
    months: 6,
  });
});

test('range calculation handles crossing into the previous year', () => {
  const now = new Date('2027-01-15T12:00:00Z');
  assert.deepEqual(trendChartRange('report', now), { start: '2026-11-01', months: 3 });
  assert.deepEqual(trendChartRange('management', now), { start: '2026-08-01', months: 6 });
});
