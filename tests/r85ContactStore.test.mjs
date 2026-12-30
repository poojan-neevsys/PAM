import assert from 'node:assert/strict';
import test from 'node:test';
import { ContactDataStore } from '../dist/stores/contacts.js';

function makeStore({ source = 'PAM', inactive = false, inactiveRows = [] } = {}) {
  const calls = [];
  const db = {
    prepare(sql) {
      return {
        get(...args) {
          if (sql.includes('SELECT source FROM contact')) return { source };
          if (sql.includes('is_active = 0') && sql.includes('SELECT 1 AS x')) return inactive ? { x: 1 } : undefined;
          if (sql.includes('WHERE email = ? AND is_active = 0')) {
            return { name: 'Jane Doe', email: args[0] };
          }
          return undefined;
        },
        all() {
          if (sql.includes('SELECT name, email FROM contact WHERE is_active = 0')) return inactiveRows;
          return [];
        },
        run(...args) {
          calls.push({ sql, args });
          return { changes: 1 };
        },
      };
    },
    exec(sql) {
      calls.push({ exec: sql });
    },
  };
  const store = Object.create(ContactDataStore.prototype);
  store.db = db;
  store.writeContactHistory = (...args) => calls.push({ contactHistory: args });
  store.writeGrantHistory = (...args) => calls.push({ grantHistory: args });
  return { store, calls };
}

test('AC1: deleting a contact whose stored source is not PAM is refused', () => {
  const { store, calls } = makeStore({ source: 'Grantor' });
  assert.equal(store.deleteRecipientContact('Jane Doe', 'jane@example.com'), 'notPam');
  assert.equal(calls.some((call) => call.exec === 'BEGIN'), false);
});

test('AC2: inactive contact keys are available for list filtering', () => {
  const { store } = makeStore({ inactiveRows: [{ name: 'Jane Doe', email: 'jane@example.com' }] });
  assert.equal(store.inactiveContactKeys().has('Jane Doe\u0000jane@example.com'), true);
});

test('AC3: restoring a contact does not update its grant assignments', () => {
  const { store, calls } = makeStore({ source: 'PAM', inactive: true });
  assert.equal(store.restoreRecipientContact('Jane Doe', 'jane@example.com', 'Reviewer'), 'ok');
  assert.equal(calls.some((call) => call.sql?.includes('grant_assignment')), false);
});

test('AC4: an inactive contact can be found by email for the restore offer', () => {
  const { store } = makeStore();
  assert.deepEqual(store.findInactiveContactByEmail('jane@example.com'), {
    name: 'Jane Doe',
    email: 'jane@example.com',
  });
});
