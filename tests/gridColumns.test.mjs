import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultGridColumnKeys,
  gridColumnKeysFor,
  parseGridColumnKeys,
  pickerChecked,
} from '../src/gridColumns.ts';

test('default grid columns include role columns and omit optional grant fields', () => {
  assert.deepEqual(defaultGridColumnKeys(), ['GMS', 'GMO', 'PO', 'PAO', 'AO', 'PI/PD']);
});

test('saved selections are limited to known columns and an empty choice stays empty', () => {
  assert.deepEqual(parseGridColumnKeys(['portfolio', 'unknown', 'portfolio']), ['portfolio']);
  assert.deepEqual(gridColumnKeysFor(null), defaultGridColumnKeys());
  assert.deepEqual(gridColumnKeysFor(['portfolio']), ['portfolio']);
  assert.deepEqual(gridColumnKeysFor([]), []);
});

test('picker links select all columns or the defaults, and otherwise retain the current choice', () => {
  const current = ['portfolio'];
  assert.deepEqual(pickerChecked('default', current), defaultGridColumnKeys());
  assert.deepEqual(pickerChecked('all', current), ['portfolio', 'grantType', 'grantSubType', 'awardingAgency', 'fundingAgency', 'GMS', 'GMO', 'PO', 'PAO', 'AO', 'PI/PD']);
  assert.deepEqual(pickerChecked(null, current), current);
});
