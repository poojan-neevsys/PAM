import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import ts from 'typescript';
import vm from 'node:vm';

const sourcePath = resolve(fileURLToPath(new URL('.', import.meta.url)), '../src/ContactsByGrant.tsx');
const source = readFileSync(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
  },
}).outputText;

const stubs = {
  './contactStore': {
    GRANT_ROLES: ['GMS', 'GMO', 'PO', 'PAO', 'AO', 'PI/PD'],
    GRANT_STATUS_DEFAULTS: ['Open', 'Pending', 'Reopened', 'Unknown'],
    filterValues(value) {
      const list = Array.isArray(value) ? value : value === undefined ? [] : [value];
      return list.map((item) => item.trim()).filter((item) => item !== '');
    },
  },
  './featureFlags': { isAssignmentEditEnabled: () => false, isContactEditEnabled: () => false },
  './EmailLink': { EmailLink: () => null },
  './RecordLinks': { ContactLink: () => null, grantDetailHref: () => '' },
  './dataFreshness': { formatStoredDate: () => '' },
  './emptyValue': { EMPTY_VALUE: '—', orEmptyDash: (value) => value },
  './Pager': { Pager: () => null, pageParams: () => ({}) },
  './gridColumns': { GRANT_GRID_OPTIONAL_COLUMNS: [], defaultGridColumnKeys: () => [] },
  './gridControls': { FilterIconButtons: () => null, FilterSearchBox: () => null, GridFilterSelect: () => null },
  'react/jsx-runtime': { jsx: () => null, jsxs: () => null, Fragment: Symbol('Fragment') },
};

const module = { exports: {} };
const context = {
  exports: module.exports,
  module,
  require(name) {
    if (!(name in stubs)) throw new Error(`Unexpected dependency: ${name}`);
    return stubs[name];
  },
  URLSearchParams,
};
vm.runInNewContext(compiled, context, { filename: 'ContactsByGrant.compiled.js' });
const { savedFilterQuery } = module.exports;

test('savedFilterQuery adds default statuses when the saved filter omits status', () => {
  const query = new URLSearchParams(savedFilterQuery({ region: ['West'] }).slice(1));
  assert.deepEqual(query.getAll('status'), ['Open', 'Pending', 'Reopened', 'Unknown']);
  assert.deepEqual(query.getAll('region'), ['West']);
});

test('savedFilterQuery preserves an explicitly selected status without adding defaults', () => {
  const query = new URLSearchParams(savedFilterQuery({ status: ['Closed'] }).slice(1));
  assert.deepEqual(query.getAll('status'), ['Closed']);
});

test('savedFilterQuery preserves an explicitly empty status selection', () => {
  const query = new URLSearchParams(savedFilterQuery({ status: [] }).slice(1));
  assert.deepEqual(query.getAll('status'), ['']);
});
