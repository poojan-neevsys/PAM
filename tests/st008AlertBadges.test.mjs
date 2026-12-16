import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const Module = require('node:module');
const sourcePath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/PaymentRequestsQueue.tsx');
const source = require('node:fs').readFileSync(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX,
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
}).outputText;
const loaded = new Module(sourcePath, module);
loaded.filename = sourcePath;
loaded.paths = Module._nodeModulePaths(path.dirname(sourcePath));
loaded._compile(compiled, sourcePath);
const { AlertBadges, gridAlertStyle } = loaded.exports;

test('alert catalogue variants use their Appian badge colours', () => {
  assert.equal(gridAlertStyle('Full Draw 120 Days').background, '#E7F6F8');
  assert.equal(gridAlertStyle('No Draw 180+ Days').background, '#FAF3D1');
  assert.equal(gridAlertStyle('No Draw 90 Days').background, '#E9E9E9');
  assert.equal(gridAlertStyle('PmtReq Overdue').color, '#B50909');
});

test('each rendered alert badge is placed on its own line', () => {
  const rendered = AlertBadges({ alerts: ['PmtReq Overdue', 'No Draw 90 Days'] });
  const badges = rendered.props.children;
  assert.equal(badges.length, 2);
  assert.deepEqual(badges.map((badge) => badge.props.style.display), ['table', 'table']);
});
