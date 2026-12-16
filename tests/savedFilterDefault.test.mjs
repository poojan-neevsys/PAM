import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import ts from 'typescript';
import vm from 'node:vm';
import { createRequire } from 'node:module';

// ES module: there is no CommonJS require, so node:sqlite is loaded through createRequire.
const require = createRequire(import.meta.url);

const sourcePath = resolve(fileURLToPath(new URL('.', import.meta.url)), '../src/contactStore.ts');
const compiled = ts.transpileModule(readFileSync(sourcePath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

const module = { exports: {} };
const context = {
  exports: module.exports,
  module,
  require(name) {
    if (name === 'node:sqlite') return require(name);
    if (name === './paymentRequestAlerts') return { paymentRequestAlertTags: () => [] };
    if (name === './gridColumns') return { roleSortOrder: () => 0 };
    throw new Error(`Unexpected dependency: ${name}`);
  },
};
vm.runInNewContext(compiled, context, { filename: 'contactStore.compiled.js' });
const { ContactStore } = module.exports;

test('defaultSavedFilter returns only the signed-in user’s marked default', () => {
  const store = new ContactStore(':memory:');
  try {
    const insert = store.db.prepare(
      'INSERT INTO PAM_USER_SAVED_FILTER (USER_EMAIL, NAME, FILTERS, IS_DEFAULT) VALUES (?, ?, ?, ?)'
    );
    insert.run('alice@example.test', 'Region West', JSON.stringify({ region: ['West'] }), 1);
    insert.run('alice@example.test', 'Other filter', JSON.stringify({ region: ['East'] }), 0);
    insert.run('bob@example.test', 'Bob default', JSON.stringify({ region: ['North'] }), 1);

    const found = store.defaultSavedFilter('alice@example.test');
    assert.equal(found?.name, 'Region West');
    assert.equal(found?.isDefault, true);
    assert.equal(found?.filters.region[0], 'West');
    assert.equal(store.defaultSavedFilter('nobody@example.test'), undefined);
  } finally {
    store.close();
  }
});
