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

test('returns the end-date validation error for an invalid date string', () => {
  const errors = exports.validateAssignmentChoices(
    [{ id: 7, name: 'Alex', endDate: '2026-13-01', action: 'Keep' }],
    '2026-06-01',
  );
  assert.equal(errors['7.end'], 'End date must be in the future');
});
