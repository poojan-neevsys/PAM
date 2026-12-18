import test from 'node:test';
import assert from 'node:assert/strict';
import { isPrimaryAssignment, joinRoles, parseRoles } from '../dist/contactStore.js';

test('classifies stored grant assignment role codes as primary', () => {
  for (const role of ['GMS', 'GMO', 'PO', 'PAO', 'PI/PD', 'AO']) {
    assert.equal(isPrimaryAssignment(role), true, `${role} should be primary`);
  }
});

test('recognizes primary assignment names in comma-separated roles', () => {
  assert.equal(isPrimaryAssignment('Other, Grant ADO'), true);
  assert.equal(isPrimaryAssignment('Other, Grant PI/PD'), true);
});

test('normalizes multiple roles to a comma-separated value', () => {
  assert.deepEqual(parseRoles(' GMS, GMO , , PO '), ['GMS', 'GMO', 'PO']);
  assert.equal(joinRoles(['GMS', ' GMO ', '', 'PO']), 'GMS,GMO,PO');
});
