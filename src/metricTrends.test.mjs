import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const sourcePath = resolve(dirname(fileURLToPath(import.meta.url)), 'metricTrends.ts');
const source = readFileSync(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
}).outputText;
const exports = {};
// Keep the module isolated and verify its default configuration with an empty environment.
runInNewContext(compiled, { exports, process: { env: {} } });
const { metricTrend, trendDaysFor } = exports;

test('formats a decrease with a rounded negative percentage and period', () => {
  const result = metricTrend(2560, 5676, 30);
  assert.equal(result.arrow, '↓');
  assert.equal(result.text, '↓ 3,116 (−55%) vs. 30 days ago');
});

test('shows an up arrow for an increase', () => {
  const result = metricTrend(15, 10, 30);
  assert.equal(result.arrow, '↑');
  assert.equal(result.text, '↑ 5 (+50%) vs. 30 days ago');
});

test('omits the percentage when the earlier count is zero', () => {
  const result = metricTrend(3, 0, 80);
  assert.equal(result.text, '↑ 3 vs. 80 days ago');
});

test('uses the UEI default, honors its configured value, and uses 30 days for other tiles', () => {
  assert.equal(trendDaysFor('uei'), 80);
  assert.equal(trendDaysFor('uei', { PAM_METRICS_TRENDDAYS_UEI: '45' }), 45);
  assert.equal(trendDaysFor('default', { PAM_METRICS_TRENDDAYS_UEI: '45' }), 30);
});
