import test from 'node:test';
import assert from 'node:assert/strict';
import { ContactStore } from '../dist/contactStore.js';

function makeStore() {
  const calls = [];
  const store = Object.create(ContactStore.prototype);
  store.listGrantorAssignments = () => [{ id: 1 }];
  store.db = {
    exec(sql) {
      calls.push({ type: 'exec', sql });
    },
    prepare(sql) {
      return {
        run(...args) {
          calls.push({ type: 'run', sql, args });
          return { changes: 1 };
        },
      };
    },
  };
  return { store, calls };
}

test('valid grantor assignment edits are persisted in a transaction with history', () => {
  const { store, calls } = makeStore();
  const result = store.updateGrantorAssignments(7, [{
    id: 1,
    name: ' Updated Name ',
    phone: '555-0100',
    email: 'updated@example.com',
    startDate: '2024-01-01',
    endDate: '2024-12-31',
  }]);

  assert.equal(result, null);
  assert.deepEqual(calls.filter((c) => c.type === 'exec').map((c) => c.sql), ['BEGIN', 'COMMIT']);
  const update = calls.find((c) => c.type === 'run' && c.sql.startsWith('UPDATE grant_assignment'));
  assert.deepEqual(update.args.slice(0, 5), ['Updated Name', '555-0100', 'updated@example.com', '2024-01-01', '2024-12-31']);
  assert.equal(calls.some((c) => c.type === 'run' && c.sql.startsWith('INSERT INTO grant_history')), true);
});

test('invalid assignment dates are rejected without starting a transaction', () => {
  const { store, calls } = makeStore();
  const result = store.updateGrantorAssignments(7, [{
    id: 1,
    name: 'Name',
    phone: '',
    email: '',
    startDate: '2024-02-30',
    endDate: '',
  }]);

  assert.equal(result['1'], 'Enter dates as yyyy-mm-dd.');
  assert.deepEqual(calls, []);
});
