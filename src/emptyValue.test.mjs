import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const sourcePath = fileURLToPath(new URL('./emptyValue.ts', import.meta.url));
const source = readFileSync(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const exportsObject = {};
new Function('exports', compiled)(exportsObject);
const { EMPTY_VALUE, orEmptyDash } = exportsObject;

test('orEmptyDash returns an en dash for empty and whitespace-only values', () => {
  assert.equal(orEmptyDash(''), EMPTY_VALUE);
  assert.equal(orEmptyDash('  \t\n'), EMPTY_VALUE);
  assert.equal(orEmptyDash(null), EMPTY_VALUE);
  assert.equal(orEmptyDash(undefined), EMPTY_VALUE);
});

test('orEmptyDash preserves a non-empty value', () => {
  assert.equal(orEmptyDash('Phone'), 'Phone');
});
