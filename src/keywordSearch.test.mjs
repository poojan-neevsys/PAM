import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const source = require('node:fs').readFileSync(new URL('./ContactsByGrant.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX,
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
}).outputText;

const stubs = {
  './contactStore': { GRANT_ROLES: ['GMS'], filterValues: require('../dist/contactStore.js').filterValues },
  './featureFlags': { isAssignmentEditEnabled: () => false, isContactEditEnabled: () => false },
  './EmailLink': { EmailLink: () => null },
  './RecordLinks': { ContactLink: () => null, grantDetailHref: () => '' },
  './dataFreshness': { formatStoredDate: () => '' },
  './emptyValue': { EMPTY_VALUE: '—', orEmptyDash: (value) => value || '—' },
  './Pager': { NoItemsMessage: () => null, Pager: () => null, pageParams: () => new URLSearchParams() },
  './gridColumns': { GRANT_GRID_OPTIONAL_COLUMNS: [], defaultGridColumnKeys: () => [] },
  './gridControls': { FilterIconButtons: () => null, FilterSearchBox: () => null, GridFilterSelect: () => null },
  'react/jsx-runtime': { jsx: () => null, jsxs: () => null, Fragment: Symbol('Fragment') },
};
const module = { exports: {} };
new Function('require', 'module', 'exports', compiled)(
  (name) => {
    if (!(name in stubs)) throw new Error(`Unexpected import: ${name}`);
    return stubs[name];
  },
  module,
  module.exports,
);
const { matchesGrantKeyword, queryFor } = module.exports;

const filters = {
  region: '', grantProgram: '', programOffice: '', gms: '', gmo: '', po: '', pao: '', ao: '', pipd: '',
};
const grant = { fain: 'ABC-123', people: { GMS: ['Jane Example'], GMO: [] } };

test('grant keyword search matches partial searchable values case-insensitively', () => {
  assert.equal(matchesGrantKeyword(grant, 'bc-1'), true);
  assert.equal(matchesGrantKeyword(grant, 'EXAM'), true);
  assert.equal(matchesGrantKeyword(grant, 'missing'), false);
});

test('grant links preserve the active keyword and page context', () => {
  assert.equal(queryFor(filters, 7, { value: 'Program A' }, 'abc'), '?value=Program+A&q=abc&grant=7');
});
