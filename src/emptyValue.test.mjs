import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const { EMPTY_VALUE, orEmptyDash } = createRequire(import.meta.url)('../dist/emptyValue.js');

test('orEmptyDash returns an en dash for empty and whitespace-only values', () => {
  assert.equal(orEmptyDash(''), EMPTY_VALUE);
  assert.equal(orEmptyDash('  \t\n'), EMPTY_VALUE);
  assert.equal(orEmptyDash(null), EMPTY_VALUE);
  assert.equal(orEmptyDash(undefined), EMPTY_VALUE);
});

test('orEmptyDash preserves a non-empty value', () => {
  assert.equal(orEmptyDash('Phone'), 'Phone');
});
