import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultGridColumnKeys,
  gridColumnKeysFor,
  parseGridColumnKeys,
  pickerChecked,
} from '../dist/gridColumns.js';

// AB#ST-010, AC1 (FR-GRT-03): default columns are Alerts, Recipient, Grant Program, Program Office, Project Period, Status,
// GMS, GMO, PO and PAO; the other grant fields and the AO and PI/PD role columns are optional.
test('default grid columns are the ST-010 defaults and omit optional grant fields', () => {
  assert.deepEqual(defaultGridColumnKeys(), [
    'alerts', 'recipient', 'grantProgram', 'programOffice', 'projectPeriod', 'status', 'GMS', 'GMO', 'PO', 'PAO',
  ]);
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
  // AB#ST-010, AC1 / AC2: every column, in grid order.
  assert.deepEqual(pickerChecked('all', current), [
    'alerts', 'recipient', 'grantProgram', 'programOffice', 'projectPeriod', 'status', 'GMS', 'GMO', 'PO', 'PAO',
    'portfolio', 'region', 'gmmMgm', 'grantType', 'grantSubType', 'awardingAgency', 'fundingAgency', 'budgetPeriod',
    'currentDocumentNumber', 'AO', 'PI/PD',
  ]);
  assert.deepEqual(pickerChecked(null, current), current);
});
