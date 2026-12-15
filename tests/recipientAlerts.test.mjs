import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const source = readFileSync(fileURLToPath(new URL('../src/recipientAlerts.ts', import.meta.url)), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const module = { exports: {} };
const mockRequire = (name) => {
  if (name === './metricTrends') return { metricTrend: () => ({ text: '' }) };
  if (name === './recipientGrid') return { recipientGridRows: () => [] };
  throw new Error(`Unexpected dependency: ${name}`);
};
new vm.Script('(function(require, module, exports) {' + outputText + '\n})', { filename: 'recipientAlerts.ts' })
  .runInThisContext()(mockRequire, module, module.exports);

 test('ueiAlertFor assigns the inclusive window boundaries and excludes days beyond 120', () => {
  const { ueiAlertFor } = module.exports;
  assert.equal(ueiAlertFor(-1), 'UEI Expired');
  assert.equal(ueiAlertFor(0), 'UEI Expiring in 30 Days');
  assert.equal(ueiAlertFor(30), 'UEI Expiring in 30 Days');
  assert.equal(ueiAlertFor(31), 'UEI Expiring in 60 Days');
  assert.equal(ueiAlertFor(60), 'UEI Expiring in 60 Days');
  assert.equal(ueiAlertFor(61), 'UEI Expiring in 120 Days');
  assert.equal(ueiAlertFor(120), 'UEI Expiring in 120 Days');
  assert.equal(ueiAlertFor(121), null);
});
