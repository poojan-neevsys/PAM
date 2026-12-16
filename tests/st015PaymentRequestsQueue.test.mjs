import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { Module } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const sourcePath = resolve(dirname(fileURLToPath(import.meta.url)), '../src/PaymentRequestsQueue.tsx');

function loadQueueModule() {
  const source = require('node:fs').readFileSync(sourcePath, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const loaded = new Module(sourcePath, module);
  loaded.filename = sourcePath;
  loaded.paths = Module._nodeModulePaths(dirname(sourcePath));
  loaded._compile(output, sourcePath);
  return loaded.exports;
}

test('queue exposes the four required tabs and a card title for each', () => {
  const { QUEUE_TABS, QUEUE_CARD_TITLES } = loadQueueModule();
  assert.deepEqual(QUEUE_TABS.map(({ key, label }) => ({ key, label })), [
    { key: 'active', label: 'Active' },
    { key: 'needsRouting', label: 'Needs Routing' },
    { key: 'overdue', label: 'Overdue' },
    { key: 'archive', label: 'Archive' },
  ]);
  assert.deepEqual(QUEUE_TABS.map(({ key }) => QUEUE_CARD_TITLES[key]), [
    'Active Payment Requests',
    'Needs Routing Payment Requests',
    'Overdue Payment Requests',
    'Archive Payment Requests',
  ]);
});
