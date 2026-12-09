import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import path from 'node:path';

const require = createRequire(import.meta.url);
const sourcePath = fileURLToPath(new URL('../src/contactStore.ts', import.meta.url));
const ts = require('typescript');
const source = readFileSync(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const module = { exports: {} };
vm.runInNewContext(compiled, {
  module,
  exports: module.exports,
  require: createRequire(sourcePath),
  __dirname: path.dirname(sourcePath),
  __filename: sourcePath,
});
const { sortAssignments } = module.exports;

test('sortAssignments orders roles and sorts names alphabetically within each role', () => {
  const input = [
    { role: 'AO', name: 'Zoe' },
    { role: 'GMS', name: 'Morgan' },
    { role: 'GMS', name: 'Alex' },
    { role: 'GMO', name: 'Taylor' },
    { role: 'PI/PD', name: 'Jordan' },
  ];

  const sorted = sortAssignments(input);
  const actual = JSON.parse(JSON.stringify(sorted.map(({ role, name }) => [role, name])));
  assert.deepEqual(actual, [
    ['GMS', 'Alex'],
    ['GMS', 'Morgan'],
    ['GMO', 'Taylor'],
    ['AO', 'Zoe'],
    ['PI/PD', 'Jordan'],
  ]);
  assert.deepEqual(input.map(({ role, name }) => [role, name]), [
    ['AO', 'Zoe'],
    ['GMS', 'Morgan'],
    ['GMS', 'Alex'],
    ['GMO', 'Taylor'],
    ['PI/PD', 'Jordan'],
  ]);
});
