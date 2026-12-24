import test from 'node:test';
import assert from 'node:assert/strict';
import { GRANT_GRID_OPTIONAL_COLUMNS, roleSortOrder, sortRoles } from '../dist/gridColumns.js';

test('sortRoles follows the specified grantor and recipient role order', () => {
  assert.deepEqual(
    sortRoles(['PI/PD', 'AO', 'PAO', 'PO', 'GMO', 'GMS']),
    ['GMS', 'GMO', 'PO', 'PAO', 'AO', 'PI/PD'],
  );
});

test('ADO and AO share rank five, PI/PD follows them, and unlisted roles rank last', () => {
  assert.equal(roleSortOrder('ADO'), 5);
  assert.equal(roleSortOrder('AO'), 5);
  assert.equal(roleSortOrder('PI/PD'), 6);
  assert.equal(roleSortOrder('Other role'), 7);
  assert.deepEqual(sortRoles(['Other role', 'PI/PD', 'AO', 'ADO', 'GMS']), [
    'GMS', 'ADO', 'AO', 'PI/PD', 'Other role',
  ]);
});

test('the grid role columns use the specified order', () => {
  const roleKeys = GRANT_GRID_OPTIONAL_COLUMNS
    .filter((column) => roleSortOrder(column.key) < 7)
    .map((column) => column.key);
  assert.deepEqual(roleKeys, ['GMS', 'GMO', 'PO', 'PAO', 'AO', 'PI/PD']);
});
