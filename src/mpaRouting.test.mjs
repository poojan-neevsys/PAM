import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import test from 'node:test';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const filename = fileURLToPath(new URL('./mpaRouting.ts', import.meta.url));
const source = readFileSync(filename, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const module = { exports: {} };
const mockedRequire = (specifier) => {
  if (specifier === './contactStore') {
    return {
      parseRoles: (role) => role.split(',').map((part) => part.trim()),
      isActiveAssignment: () => true,
    };
  }
  if (specifier === './featureFlags') return require('../dist/featureFlags.js');
  return require(specifier);
};
const wrapper = vm.runInThisContext(`(function (exports, require, module, __filename, __dirname) { ${compiled}\n})`, {
  filename,
});
wrapper(module.exports, mockedRequire, module, filename, new URL('.', `file://${filename}`).pathname);

const { uniqueEmails, selectAssignmentRecipients } = module.exports;

test('uniqueEmails trims addresses and deduplicates without regard to case', () => {
  assert.deepEqual(uniqueEmails([' owner@example.com ', 'OWNER@example.com', '', 'second@example.com']), [
    'owner@example.com',
    'second@example.com',
  ]);
});

test('selectAssignmentRecipients emails all owners after a document change', () => {
  assert.deepEqual(
    selectAssignmentRecipients(
      { owners: ['old@example.com'], documentNumber: 'DOC-1' },
      { owners: ['old@example.com', 'new@example.com'], documentNumber: 'DOC-2' },
    ),
    ['old@example.com', 'new@example.com'],
  );
});

test('selectAssignmentRecipients emails only added owners when the document is unchanged', () => {
  assert.deepEqual(
    selectAssignmentRecipients(
      { owners: ['old@example.com'], documentNumber: 'DOC-1' },
      { owners: ['OLD@example.com', 'new@example.com'], documentNumber: 'DOC-1' },
    ),
    ['new@example.com'],
  );
});
