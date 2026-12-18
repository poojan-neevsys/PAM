import test from 'node:test';
import assert from 'node:assert/strict';
import { savedFilterApplied, savedFilterToggled } from '../dist/ContactsByGrant.js';

const plain = (value) => Object.fromEntries(Object.entries(value));

test('savedFilterApplied matches saved values without depending on value order', () => {
  assert.equal(
    savedFilterApplied(
      { portfolio: ['North', 'South'], region: ['West'] },
      { portfolio: ['South', 'North'] },
    ),
    true,
  );
});

test('savedFilterToggled applies saved values and preserves fields the saved filter does not set', () => {
  const next = plain(savedFilterToggled(
    { portfolio: ['Old'], region: ['West'] },
    { portfolio: ['North'] },
  ));
  assert.deepEqual(Array.from(next.portfolio), ['North']);
  assert.deepEqual(Array.from(next.region), ['West']);
});

test('savedFilterToggled removes an applied filter and preserves unrelated fields', () => {
  const next = plain(savedFilterToggled(
    { portfolio: ['North'], region: ['West'] },
    { portfolio: ['North'] },
  ));
  assert.equal(next.portfolio, undefined);
  assert.deepEqual(Array.from(next.region), ['West']);
});

test('removing an applied status filter keeps the explicit no-status-restriction state', () => {
  const next = plain(savedFilterToggled(
    { status: ['Closed'], portfolio: ['North'] },
    { status: ['Closed'] },
  ));
  assert.deepEqual(Array.from(next.status), []);
  assert.deepEqual(Array.from(next.portfolio), ['North']);
});
