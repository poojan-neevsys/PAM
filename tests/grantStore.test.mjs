import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import path from 'node:path';

const require = createRequire(import.meta.url);
const sourcePath = fileURLToPath(new URL('../src/contactStore.ts', import.meta.url));
const ts = require('typescript');
const source = require('node:fs').readFileSync(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const compiledModule = { exports: {} };
vm.runInNewContext(compiled, {
  module: compiledModule,
  exports: compiledModule.exports,
  require: createRequire(sourcePath),
  __dirname: path.dirname(sourcePath),
  __filename: sourcePath,
});
const { ContactStore } = compiledModule.exports;

test('listGrants excludes closed grants and applies text and role filters', () => {
  const store = new ContactStore(':memory:');
  const db = store.db;
  const insertGrant = db.prepare(
    'INSERT INTO grant_record (fain, status, region, grant_program, program_office) VALUES (?, ?, ?, ?, ?)'
  );
  const activeId = Number(insertGrant.run('FAIN-A', ' active ', 'North', 'Program One', 'Office A').lastInsertRowid);
  insertGrant.run('FAIN-C', ' closed ', 'North', 'Program One', 'Office A');
  db.prepare(
    'INSERT INTO grant_assignment (grant_id, role, name) VALUES (?, ?, ?)'
  ).run(activeId, 'GMS', 'Alex Example');

  const allRows = store.listGrants();
  assert.deepEqual(allRows.map((row) => row.fain), ['FAIN-A']);
  assert.deepEqual(store.listGrants({ region: 'north', gms: 'alex' }).map((row) => row.fain), ['FAIN-A']);
  assert.deepEqual(store.listGrants({ gms: 'missing' }).map((row) => row.fain), []);
});
