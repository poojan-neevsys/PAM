import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const source = await readFile(fileURLToPath(new URL('../src/ContactsByGrant.tsx', import.meta.url)), 'utf8');

function functionSource(name) {
  const start = source.indexOf(`export function ${name}(`);
  assert.notEqual(start, -1, `${name} should be present`);
  const end = source.indexOf('\n}', start);
  assert.notEqual(end, -1, `${name} should have a function body`);
  return source.slice(start, end + 2)
    .replace('export function ', 'function ')
    .replace(/\(current: GrantFilters, saved: GrantFilters\): boolean/, '(current, saved)')
    .replace(/\(current: GrantFilters, saved: GrantFilters\): GrantFilters/, '(current, saved)')
    .replace('const next: GrantFilters =', 'const next =');
}

const context = {
  FILTER_FIELDS: [
    'portfolio', 'region', 'grantProgram', 'programOffice', 'status',
    'gms', 'gmo', 'po', 'pao', 'ao', 'pipd',
  ].map((name) => ({ name })),
  filterValues(value) {
    const values = Array.isArray(value) ? value : value === undefined ? [] : [value];
    return values.map((item) => item.trim()).filter((item) => item !== '');
  },
};
vm.createContext(context);
vm.runInContext(`${functionSource('savedFilterApplied')}\n${functionSource('savedFilterToggled')}`, context);

const plain = (value) => Object.fromEntries(Object.entries(value));

test('savedFilterApplied matches saved values without depending on value order', () => {
  assert.equal(
    context.savedFilterApplied(
      { portfolio: ['North', 'South'], region: ['West'] },
      { portfolio: ['South', 'North'] },
    ),
    true,
  );
});

test('savedFilterToggled applies saved values and preserves fields the saved filter does not set', () => {
  const next = plain(context.savedFilterToggled(
    { portfolio: ['Old'], region: ['West'] },
    { portfolio: ['North'] },
  ));
  assert.deepEqual(Array.from(next.portfolio), ['North']);
  assert.deepEqual(Array.from(next.region), ['West']);
});

test('savedFilterToggled removes an applied filter and preserves unrelated fields', () => {
  const next = plain(context.savedFilterToggled(
    { portfolio: ['North'], region: ['West'] },
    { portfolio: ['North'] },
  ));
  assert.equal(next.portfolio, undefined);
  assert.deepEqual(Array.from(next.region), ['West']);
});

test('removing an applied status filter keeps the explicit no-status-restriction state', () => {
  const next = plain(context.savedFilterToggled(
    { status: ['Closed'], portfolio: ['North'] },
    { status: ['Closed'] },
  ));
  assert.deepEqual(Array.from(next.status), []);
  assert.deepEqual(Array.from(next.portfolio), ['North']);
});
