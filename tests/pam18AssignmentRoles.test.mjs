import test from 'node:test';
import assert from 'node:assert/strict';
import { grantRoleCode, isPrimaryAssignment, roleSpellings } from '../dist/stores/assignmentModel.js';

test('Grant ADO and stored AO both resolve to the AO role spellings', () => {
  assert.equal(grantRoleCode('Grant ADO'), 'AO');
  assert.equal(grantRoleCode('AO'), 'AO');
  assert.deepEqual(roleSpellings('AO'), ['AO', 'GrantADO', 'ADO']);
});

test('Grant ADO and AO are primary assignment roles', () => {
  assert.equal(isPrimaryAssignment('Grant ADO'), true);
  assert.equal(isPrimaryAssignment('AO'), true);
  assert.equal(isPrimaryAssignment('GMS'), true);
  assert.equal(isPrimaryAssignment('Recipient Contact'), false);
});
