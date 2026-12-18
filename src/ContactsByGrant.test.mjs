import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { matchesGrantKeyword, KEYWORD_PLACEHOLDER } = require('../dist/ContactsByGrant.js');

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
