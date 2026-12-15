import test from 'node:test';
import assert from 'node:assert/strict';
import { ContactStore } from '../dist/contactStore.js';

test('addSavedFilter stores the trimmed name and non-empty Grants filter values for the user', () => {
  let sql;
  let args;
  const store = Object.create(ContactStore.prototype);
  store.db = {
    prepare(statement) {
      sql = statement;
      return {
        run(...values) {
          args = values;
          return { lastInsertRowid: 17 };
        },
      };
    },
  };

  const id = store.addSavedFilter('person@example.com', '  My filter  ', {
    portfolio: [' North ', ''],
    status: [],
    region: 'West',
  });

  assert.equal(id, 17);
  assert.match(sql, /INSERT INTO PAM_USER_SAVED_FILTER/);
  assert.match(sql, /IS_DEFAULT, CREATED_AT\) VALUES \(\?, \?, \?, 0, \?\)/);
  assert.equal(args[0], 'person@example.com');
  assert.equal(args[1], 'My filter');
  assert.deepEqual(JSON.parse(args[2]), { portfolio: ['North'], region: ['West'] });
  assert.equal(Number.isNaN(Date.parse(args[3])), false);
});
