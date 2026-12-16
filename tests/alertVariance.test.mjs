import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as ts from 'typescript';

const source = readFileSync(new URL('../src/alertVariance.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { appianVariance } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

test('appianVariance reports an exact match', () => {
  const result = appianVariance(12, 12);
  assert.equal(result.withinTolerance, true);
  assert.match(result.text, /Matches Appian Test/);
});

test('appianVariance includes the 0.5% boundary and rejects larger differences', () => {
  assert.equal(appianVariance(1005, 1000).withinTolerance, true);
  const outside = appianVariance(1006, 1000);
  assert.equal(outside.withinTolerance, false);
  assert.match(outside.text, /Explanation:/);
});

test('appianVariance explains a nonzero local count when Appian Test is zero', () => {
  const result = appianVariance(1, 0);
  assert.equal(result.withinTolerance, false);
  assert.match(result.text, /Appian Test shows none/);
});

test('appianVariance reports unavailable counts for missing or invalid Appian values', () => {
  for (const appian of [undefined, -1, Number.NaN]) {
    const result = appianVariance(1, appian);
    assert.equal(result.withinTolerance, undefined);
    assert.match(result.text, /No same-day Appian Test count is loaded/);
  }
});
