import test from 'node:test';
import assert from 'node:assert/strict';
import { ContactStore } from '../dist/contactStore.js';

test('savedFilterNameTaken trims the name and scopes the lookup to user and grid', () => {
  const store = Object.create(ContactStore.prototype);
  let statement;
  let args;
  store.db = {
    prepare(sql) {
      statement = sql;
      return {
        get(...values) {
          args = values;
          return { id: 1 };
        },
      };
    },
  };

  assert.equal(store.savedFilterNameTaken('person@example.com', '  My filter  ', 'grants'), true);
  assert.match(statement, /USER_EMAIL = \? AND GRID_ID = \? AND NAME = \?/);
  assert.deepEqual(args, ['person@example.com', 'grants', 'My filter']);
});
