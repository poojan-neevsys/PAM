import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync('src/EditGrantorAssignment.tsx', 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
  },
}).outputText;
const exports = {};
vm.runInNewContext(compiled, {
  exports,
  require: (name) => {
    if (name === 'react/jsx-runtime') return { jsx() {}, jsxs() {} };
    throw new Error(`Unexpected module: ${name}`);
  },
});
const validateAssignmentChoices = exports.validateAssignmentChoices;
const plain = (value) => Object.fromEntries(Object.entries(value));

test('requires an allowed action for each edit', () => {
  assert.deepEqual(
    plain(validateAssignmentChoices([{ id: 7, name: 'Alex', endDate: '', action: '' }], '2026-06-01')),
    { '7.action': 'A value is required' },
  );
});

test('requires a nonblank assignee for Change but not Keep', () => {
  assert.deepEqual(
    plain(validateAssignmentChoices([{ id: 7, name: '  ', endDate: '', action: 'Change' }], '2026-06-01')),
    { '7.name': 'A value is required' },
  );
  assert.deepEqual(
    plain(validateAssignmentChoices([{ id: 7, name: '', endDate: '', action: 'Keep' }], '2026-06-01')),
    {},
  );
});

test('requires a supplied end date to be after today and permits an empty date', () => {
  assert.deepEqual(
    plain(validateAssignmentChoices([{ id: 7, name: 'Alex', endDate: '2026-06-01', action: 'Keep' }], '2026-06-01')),
    { '7.end': 'End date must be in the future' },
  );
  assert.deepEqual(
    plain(validateAssignmentChoices([{ id: 7, name: 'Alex', endDate: '', action: 'Keep' }], '2026-06-01')),
    {},
  );
  assert.deepEqual(
    plain(validateAssignmentChoices([{ id: 7, name: 'Alex', endDate: '2026-06-02', action: 'Keep' }], '2026-06-01')),
    {},
  );
});
