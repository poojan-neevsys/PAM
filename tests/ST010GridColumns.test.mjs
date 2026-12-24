import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GRANT_GRID_OPTIONAL_COLUMNS,
  defaultGridColumnKeys,
  gridColumnKeysFor,
  parseGridColumnKeys,
} from '../dist/gridColumns.js';

test('Grants grid defaults contain the requested default columns in order', () => {
  assert.deepEqual(defaultGridColumnKeys(), [
    'alerts',
    'recipient',
    'grantProgram',
    'programOffice',
    'projectPeriod',
    'status',
    'GMS',
    'GMO',
    'PO',
    'PAO',
  ]);
});

test('all requested optional Grants columns are available and not defaulted', () => {
  const optionalLabels = GRANT_GRID_OPTIONAL_COLUMNS
    .filter((column) => !column.defaultShown)
    .map((column) => column.label);

  for (const label of [
    'Portfolio',
    'Region',
    'GMM/MGM',
    'Grant Type',
    'Grant Sub-Type',
    'Awarding Agency',
    'Funding Agency',
    'Budget Period',
    'Current Document Number',
  ]) {
    assert.ok(optionalLabels.includes(label), `${label} should be available as an optional column`);
  }
});

test('saved column keys are restricted to known columns and null selects the defaults', () => {
  assert.deepEqual(gridColumnKeysFor(null), defaultGridColumnKeys());
  assert.deepEqual(parseGridColumnKeys(['region', 'unknown', 'region', 'portfolio']), [
    'portfolio',
    'region',
  ]);
});
