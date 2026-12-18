import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { isoDateParam, linkedGrantOptions, peopleChoices } = require('../dist/routes/grantHelpers.js');

test('people choices retain separate Name (email) entries for same-name staff', () => {
  const store = {
    listGrantPeople(role) {
      if (role !== 'GMS') return [];
      return [
        { name: 'Same Name', email: 'one@example.org' },
        { name: 'Same Name', email: 'two@example.org' },
      ];
    },
  };

  const choices = peopleChoices(store);
  assert.equal(choices.options.gms.length, 2);
  assert.deepEqual(
    Object.values(choices.labels.gms).sort(),
    ['Same Name (one@example.org)', 'Same Name (two@example.org)']
  );
});

test('linked grant choices narrow to selected region and program office', () => {
  const choices = linkedGrantOptions(
    { programOffice: ['Office A', 'Office B'], grantProgram: ['Program A', 'Program B'] },
    [
      { region: 'East', programOffice: 'Office A', grantProgram: 'Program A' },
      { region: 'West', programOffice: 'Office B', grantProgram: 'Program B' },
    ],
    { region: ['East'], programOffice: ['Office A'] },
    [
      { key: 'Program A', value: 'Office A' },
      { key: 'Program B', value: 'Office B' },
    ]
  );

  assert.deepEqual(choices, {
    programOffice: ['Office A'],
    grantProgram: ['Program A'],
  });
});

test('date bounds accept real ISO dates and reject impossible dates', () => {
  assert.equal(isoDateParam('2026-02-28'), '2026-02-28');
  assert.equal(isoDateParam('2026-02-30'), '');
  assert.equal(isoDateParam(null), '');
});
