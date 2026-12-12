const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const sourcePath = path.join(__dirname, 'pmsGrantLookup.ts');
const source = fs.readFileSync(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const loaded = new Module(sourcePath, module);
loaded.filename = sourcePath;
loaded.paths = Module._nodeModulePaths(__dirname);
loaded._compile(compiled, sourcePath);
const { findGrantsForRequest } = loaded.exports;

const lineItem = (overrides = {}) => ({
  documentNumber: 'LINE-DOC',
  subaccountNumber: 'SUB-1',
  payeeAccountNumber: 'PAY-1',
  status: 'O',
  remaining: 10,
  ...overrides,
});

const grant = (fain, overrides = {}) => ({
  grantKey: `key-${fain}`,
  fain,
  recipientUei: 'UEI-1',
  recipientName: 'Recipient',
  gsModule: 'Module',
  grantProgram: 'Program',
  ...overrides,
});

test('uses an open line item and falls back to its document number when the parsed summary is missing', () => {
  const summary = grant('FAIN-1');
  const lineLookups = [];
  const summaryLookups = [];
  const source = {
    findLineItems(subaccount, payee) {
      lineLookups.push([subaccount, payee]);
      return [lineItem({ status: 'C' }), lineItem({ remaining: 0 }), lineItem()];
    },
    findDocumentSummary(documentNumber) {
      summaryLookups.push(documentNumber);
      return documentNumber === 'LINE-DOC' ? summary : null;
    },
    splitCombinedFain(fain) {
      return [fain];
    },
    findGrantByFain() {
      assert.fail('single FAIN should use the summary directly');
    },
  };

  const result = findGrantsForRequest(source, {
    documentNumber: 'PARSED-DOC',
    subaccountNumber: ' SUB-1 ',
    payeeAccountNumber: ' PAY-1 ',
  });

  assert.deepEqual(lineLookups, [['SUB-1', 'PAY-1']]);
  assert.deepEqual(summaryLookups, ['PARSED-DOC', 'LINE-DOC']);
  assert.deepEqual(result.map((item) => item.fain), ['FAIN-1']);
});

test('resolves each part of a combined FAIN', () => {
  const resolved = [];
  const source = {
    findLineItems: () => [lineItem()],
    findDocumentSummary: () => grant('FAIN-1/FAIN-2'),
    splitCombinedFain(fain) {
      return fain.split('/');
    },
    findGrantByFain(fain) {
      resolved.push(fain);
      return grant(fain);
    },
  };

  const result = findGrantsForRequest(source, {
    documentNumber: 'DOC',
    subaccountNumber: 'SUB-1',
    payeeAccountNumber: 'PAY-1',
  });

  assert.deepEqual(resolved, ['FAIN-1', 'FAIN-2']);
  assert.deepEqual(result.map((item) => item.fain), ['FAIN-1', 'FAIN-2']);
});

test('returns no grants and does not look up a summary when there is no matching line item', () => {
  let summaryLookups = 0;
  const source = {
    findLineItems: () => [lineItem({ status: 'C' }), lineItem({ remaining: 0 })],
    findDocumentSummary() {
      summaryLookups += 1;
      return grant('FAIN-1');
    },
    findGrantByFain: () => null,
  };

  const result = findGrantsForRequest(source, {
    documentNumber: 'DOC',
    subaccountNumber: 'SUB-1',
    payeeAccountNumber: 'PAY-1',
  });

  assert.deepEqual(result, []);
  assert.equal(summaryLookups, 0);
});
