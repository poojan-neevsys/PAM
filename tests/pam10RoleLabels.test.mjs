import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/contactStore.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
const { grantRoleLabel } = await import(moduleUrl);

test('grantRoleLabel gives panel labels for stored grant role codes', () => {
  assert.equal(grantRoleLabel('GMS'), 'GMS Assignment');
  assert.equal(grantRoleLabel('PI/PD'), 'Grant PI/PD');
  assert.equal(grantRoleLabel('AO'), 'AO');
  assert.equal(grantRoleLabel(' GMS Assignment '), 'GMS Assignment');
});
