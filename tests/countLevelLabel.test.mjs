import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import ts from 'typescript';
import { fileURLToPath } from 'node:url';

const sourcePath = fileURLToPath(new URL('../src/grantMetricTiles.ts', import.meta.url));
const source = readFileSync(sourcePath, 'utf8');
const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS });
const module = { exports: {} };
runInNewContext(compiled, {
  exports: module.exports,
  module,
  require: () => ({ TREND_DAYS_DEFAULT: 30 }),
});

 test('labels grant-level counts', () => {
  assert.equal(module.exports.countLevelLabel('grant'), 'Level: Grant');
});

test('labels document-number-level counts', () => {
  assert.equal(module.exports.countLevelLabel('document number'), 'Level: Document number');
});
