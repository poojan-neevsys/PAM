import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const ts = require('typescript');

function loadGrantDetailTabParser() {
  const source = readFileSync(new URL('../src/ContactsByGrant.tsx', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.React,
    },
  }).outputText;
  const module = { exports: {} };
  const contactStore = new Proxy({
    GRANT_ROLES: ['GMS', 'GMO', 'PO', 'PAO', 'AO', 'PI/PD'],
    GRANT_STATUS_DEFAULTS: [],
    RECIPIENT_CONTACT_ROLES: ['AO', 'PI/PD'],
  }, { get: (target, key) => target[key] ?? (() => []) });
  const mocks = {
    react: { createElement: () => ({}) },
    './contactStore': contactStore,
  };
  const sandbox = {
    module,
    exports: module.exports,
    require: (name) => mocks[name] ?? new Proxy({}, { get: () => () => [] }),
    URLSearchParams,
  };
  vm.runInNewContext(compiled, sandbox, { filename: 'ContactsByGrant.tsx' });
  return module.exports.parseGrantDetailTab;
}

test('Grant Detail tab parser selects Contacts and History and defaults to Grant Information otherwise', () => {
  const parseGrantDetailTab = loadGrantDetailTabParser();
  assert.equal(parseGrantDetailTab(null), 'info');
  assert.equal(parseGrantDetailTab('contacts'), 'contacts');
  assert.equal(parseGrantDetailTab('history'), 'history');
  assert.equal(parseGrantDetailTab('unknown'), 'info');
});
