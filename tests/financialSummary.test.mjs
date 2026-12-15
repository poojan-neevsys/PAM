import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const sourcePath = fileURLToPath(new URL('../src/financialSummary.ts', import.meta.url));
const source = await readFile(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const moduleObject = { exports: {} };
const mockEmptyValue = '—';
const mockRequire = (id) => {
  if (id === './emptyValue') {
    return {
      EMPTY_VALUE: mockEmptyValue,
      orEmptyDash: (value) => (value.trim() === '' ? mockEmptyValue : value),
    };
  }
  return require(id);
};
new Function('require', 'module', 'exports', compiled)(mockRequire, moduleObject, moduleObject.exports);
const financialSummary = moduleObject.exports;

const line = (overrides = {}) => ({
  documentNumber: 'DOC-1',
  documentStatus: 'OPEN',
  alerts: [],
  fy: '2026',
  can: 'CAN-1',
  obligationStart: '2025-10-01',
  obligationEnd: '2026-09-30',
  authorized: 1000,
  charged: 300,
  disbursed: 200,
  expired: 50,
  grants: [
    { grantNumber: 'G-1', pmsStatus: 'Active' },
    { grantNumber: 'G-2', pmsStatus: 'Pending' },
  ],
  ...overrides,
});

test('Active excludes CLOSED lines and All retains every line', () => {
  const lines = [line(), line({ documentNumber: 'DOC-2', documentStatus: ' closed ' })];
  assert.deepEqual(financialSummary.filterFinancialLines(lines, 'active').map((item) => item.documentNumber), ['DOC-1']);
  assert.deepEqual(financialSummary.filterFinancialLines(lines, 'all').map((item) => item.documentNumber), ['DOC-1', 'DOC-2']);
});

test('rows format amounts and preserve the grant status order', () => {
  const [row] = financialSummary.financialSummaryRows([line({ authorized: 1234.5 })], 'all');
  assert.equal(row.authorized, '$1,234.50');
  assert.equal(row.charged, '$300.00');
  assert.equal(row.disbursed, '$200.00');
  assert.equal(row.expired, '$50.00');
  assert.equal(row.remaining, '$984.50');
  assert.deepEqual(row.pmsStatuses, ['Active', 'Pending']);
});

test('remaining amount is zero for nonpositive authorization and never negative', () => {
  assert.equal(financialSummary.remainingAmount(0, 10, 5), 0);
  assert.equal(financialSummary.remainingAmount(-1, 0, 0), 0);
  assert.equal(financialSummary.remainingAmount(100, 90, 20), 0);
});

test('a missing expired amount is displayed as a placeholder and counted as zero', () => {
  const [row] = financialSummary.financialSummaryRows([line({ expired: null })], 'all');
  assert.equal(row.expired, mockEmptyValue);
  assert.equal(row.remaining, '$800.00');
});
