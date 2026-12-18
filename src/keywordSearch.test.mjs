import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { matchesGrantKeyword, queryFor } = require('../dist/ContactsByGrant.js');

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
