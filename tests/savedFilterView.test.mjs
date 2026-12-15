import test from 'node:test';
import assert from 'node:assert/strict';
import { ContactStore } from '../dist/contactStore.js';

test('savedFilterNameTaken returns false when no matching user and grid filter exists', () => {
  const store = Object.create(ContactStore.prototype);
  let args;
  store.db = {
    prepare() {
      return {
        get(...values) {
          args = values;
          return undefined;
        },
      };
    },
  };

  assert.equal(store.savedFilterNameTaken('person@example.com', 'My filter', 'grants'), false);
  assert.deepEqual(args, ['person@example.com', 'grants', 'My filter']);
});

test('addSavedFilter stores the provided grid, keyword, and tab', () => {
  const store = Object.create(ContactStore.prototype);
  let args;
  store.db = {
    prepare() {
      return {
        run(...values) {
          args = values;
          return { lastInsertRowid: 23 };
        },
      };
    },
  };

  const id = store.addSavedFilter(
    'person@example.com',
    'My filter',
    { region: ['West'] },
    false,
    { gridId: 'grants', keyword: '  FAIN-7  ', tab: '  Pending  ' }
  );

  assert.equal(id, 23);
  assert.equal(args[0], 'person@example.com');
  assert.equal(args[1], 'My filter');
  assert.deepEqual(JSON.parse(args[2]), { region: ['West'] });
  assert.equal(args[3], 'grants');
  assert.equal(args[4], 'FAIN-7');
  assert.equal(args[5], 'Pending');
  assert.equal(Number.isNaN(Date.parse(args[6])), false);
});
