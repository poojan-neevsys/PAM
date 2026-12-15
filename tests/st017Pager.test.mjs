import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const source = await readFile(new URL('../src/Pager.tsx', import.meta.url), 'utf8');
const javascript = ts.transpile(source, {
  module: ts.ModuleKind.CommonJS,
  jsx: ts.JsxEmit.ReactJSX,
  target: ts.ScriptTarget.ES2022,
});
const pager = {};
new Function('exports', 'require', javascript)(pager, require);

test('clampLoadMoreShown caps the displayed count at 500 and at the total', () => {
  assert.equal(pager.clampLoadMoreShown(520, 900), 500);
  assert.equal(pager.clampLoadMoreShown(20, 7), 7);
});

test('clampLoadMoreShown handles negative, fractional, and non-finite limits', () => {
  assert.equal(pager.clampLoadMoreShown(-3, 100), 0);
  assert.equal(pager.clampLoadMoreShown(12.9, 100), 12);
  assert.equal(pager.clampLoadMoreShown(Number.POSITIVE_INFINITY, 100), 0);
});
