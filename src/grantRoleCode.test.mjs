import assert from 'node:assert/strict';
import { test } from 'node:test';
import { grantRoleCode } from '../dist/contactStore.js';

test('grantRoleCode maps long assignment names to their grant role codes', () => {
  assert.equal(grantRoleCode('GMS Assignment'), 'GMS');
  assert.equal(grantRoleCode('GMO Assignment'), 'GMO');
  assert.equal(grantRoleCode('PO Assignment'), 'PO');
  assert.equal(grantRoleCode('PAO Assignment'), 'PAO');
  assert.equal(grantRoleCode('Grant PI/PD'), 'PI/PD');
});

test('grantRoleCode trims mapped role names and leaves other roles unchanged', () => {
  assert.equal(grantRoleCode(' GMS Assignment '), 'GMS');
  assert.equal(grantRoleCode('AO'), 'AO');
  assert.equal(grantRoleCode('Other Role'), 'Other Role');
});
