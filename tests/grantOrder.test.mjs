import test from 'node:test';
import assert from 'node:assert/strict';
import { GrantStore } from '../dist/stores/grants.js';

function storeForOrder() {
  const store = Object.create(GrantStore.prototype);
  store.assignmentRoles = () => ['GMS'];
  return store;
}

test('role sorting keeps grants without a role name last in either direction', () => {
  const store = storeForOrder();

  for (const sortDir of ['asc', 'desc']) {
    const order = store.grantOrder({ sort: 'GMS', sortDir });
    assert.match(order.sql, /IS NULL ASC/);
    assert.match(order.sql, new RegExp(`LOWER\\(TRIM\\(a\\.name\\)\\).* ${sortDir.toUpperCase()}`));
  }
});

test('an unknown sort value uses the default FAIN ascending order', () => {
  const order = storeForOrder().grantOrder({ sort: 'not-allowed', sortDir: 'desc' });
  assert.match(order.sql, /^g\.fain ASC/);
});
