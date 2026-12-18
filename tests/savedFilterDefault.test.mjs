import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { ContactStore } = createRequire(import.meta.url)('../dist/contactStore.js');

test('defaultSavedFilter returns only the signed-in user’s marked default', () => {
  const store = new ContactStore(':memory:');
  try {
    const insert = store.db.prepare(
      'INSERT INTO PAM_USER_SAVED_FILTER (USER_EMAIL, NAME, FILTERS, IS_DEFAULT) VALUES (?, ?, ?, ?)'
    );
    insert.run('alice@example.test', 'Region West', JSON.stringify({ region: ['West'] }), 1);
    insert.run('alice@example.test', 'Other filter', JSON.stringify({ region: ['East'] }), 0);
    insert.run('bob@example.test', 'Bob default', JSON.stringify({ region: ['North'] }), 1);

    const found = store.defaultSavedFilter('alice@example.test');
    assert.equal(found?.name, 'Region West');
    assert.equal(found?.isDefault, true);
    assert.equal(found?.filters.region[0], 'West');
    assert.equal(store.defaultSavedFilter('nobody@example.test'), undefined);
  } finally {
    store.close();
  }
});
