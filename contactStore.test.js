const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateContact } = require('./dist/contactStore.js');

test('validateContact accepts trimmed values within the supported limits', () => {
  assert.equal(validateContact({ name: '  Ada Lovelace  ', email: ' ada@example.com ' }), null);
  assert.equal(validateContact({ name: 'a'.repeat(200), email: 'x'.repeat(250) + '@b.c' }), null);
});

test('validateContact rejects empty or overlong names and invalid or overlong emails', () => {
  assert.notEqual(validateContact({ name: '   ', email: 'ada@example.com' }), null);
  assert.notEqual(validateContact({ name: 'a'.repeat(201), email: 'ada@example.com' }), null);
  assert.notEqual(validateContact({ name: 'Ada', email: 'not-an-email' }), null);
  assert.notEqual(validateContact({ name: 'Ada', email: 'x'.repeat(251) + '@b.c' }), null);
});
