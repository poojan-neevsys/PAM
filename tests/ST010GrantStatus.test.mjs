import assert from 'node:assert/strict';
import test from 'node:test';
import { grantStatusValue } from '../dist/contactStore.js';

test('grantStatusValue maps PMS status codes to readable labels', () => {
  assert.equal(grantStatusValue('O'), 'Open');
  assert.equal(grantStatusValue('P'), 'Pending');
  assert.equal(grantStatusValue('R'), 'Reopened');
  assert.equal(grantStatusValue('C'), 'Closed');
});

test('grantStatusValue maps unrecognized and missing statuses to Unknown', () => {
  assert.equal(grantStatusValue('X'), 'Unknown');
  assert.equal(grantStatusValue(''), 'Unknown');
  assert.equal(grantStatusValue(undefined), 'Unknown');
});
