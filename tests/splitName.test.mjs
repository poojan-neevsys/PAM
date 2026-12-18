import test from 'node:test';
import assert from 'node:assert/strict';
import { splitName } from '../dist/contactStore.js';

test('splitName assigns the first word to firstName and the remaining words to lastName', () => {
  assert.deepEqual(splitName('  Ada Lovelace Byron  '), {
    firstName: 'Ada',
    lastName: 'Lovelace Byron',
  });
});

test('splitName handles a single word and collapses whitespace in the last name', () => {
  assert.deepEqual(splitName('Grace'), { firstName: 'Grace', lastName: '' });
  assert.deepEqual(splitName('Grace   Hopper'), { firstName: 'Grace', lastName: 'Hopper' });
});
