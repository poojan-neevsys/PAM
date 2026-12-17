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

const roles = ['GMS'];
const stubs = {
  './contactStore': { GRANT_ROLES: roles },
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
const { matchesGrantKeyword, KEYWORD_PLACEHOLDER } = module.exports;

const grant = {
  fain: 'ABC-123',
  people: { GMS: ['Jane Example'], GMO: [] },
};

test('matches partial FAIN and role-name keywords without regard to case', () => {
  assert.equal(matchesGrantKeyword(grant, 'bc-1'), true);
  assert.equal(matchesGrantKeyword(grant, 'EXAM'), true);
});

test('does not match unrelated keywords and treats a blank keyword as no filter', () => {
  assert.equal(matchesGrantKeyword(grant, 'not present'), false);
  assert.equal(matchesGrantKeyword(grant, '   '), true);
});

test('exports the required keyword placeholder', () => {
  assert.equal(KEYWORD_PLACEHOLDER, 'Search using keywords...');
});
