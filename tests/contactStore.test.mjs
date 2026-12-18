import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { sortAssignments } = createRequire(import.meta.url)('../dist/contactStore.js');

test('sortAssignments orders roles and sorts names alphabetically within each role', () => {
  const input = [
    { role: 'AO', name: 'Zoe' },
    { role: 'GMS', name: 'Morgan' },
    { role: 'GMS', name: 'Alex' },
    { role: 'GMO', name: 'Taylor' },
    { role: 'PI/PD', name: 'Jordan' },
  ];

  const sorted = sortAssignments(input);
  const actual = JSON.parse(JSON.stringify(sorted.map(({ role, name }) => [role, name])));
  assert.deepEqual(actual, [
    ['GMS', 'Alex'],
    ['GMS', 'Morgan'],
    ['GMO', 'Taylor'],
    ['AO', 'Zoe'],
    ['PI/PD', 'Jordan'],
  ]);
  assert.deepEqual(input.map(({ role, name }) => [role, name]), [
    ['AO', 'Zoe'],
    ['GMS', 'Morgan'],
    ['GMS', 'Alex'],
    ['GMO', 'Taylor'],
    ['PI/PD', 'Jordan'],
  ]);
});
