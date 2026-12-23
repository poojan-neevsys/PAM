import test from 'node:test';
import assert from 'node:assert/strict';
import { ContactStore } from '../dist/contactStore.js';

test('listGrants applies recipient and status filters in its database query', () => {
  const store = new ContactStore(':memory:');
  try {
    const db = store.db;
    const first = Number(db.prepare('INSERT INTO grant_record (fain, status, recipient) VALUES (?, ?, ?)').run('F-1', 'O', 'Recipient A').lastInsertRowid);
    db.prepare('INSERT INTO grant_record (fain, status, recipient) VALUES (?, ?, ?)').run('F-2', 'O', 'Recipient B');
    db.prepare('INSERT INTO grant_record (fain, status, recipient) VALUES (?, ?, ?)').run('F-3', 'C', 'Recipient A');
    db.prepare('INSERT INTO grant_assignment (grant_id, role, name, start_date) VALUES (?, ?, ?, ?)').run(first, 'GMS', 'Alice', '2020-01-01');

    const rows = store.listGrants({ recipient: ['Recipient A'], status: ['Open'] });
    assert.deepEqual(rows.map((row) => ({ fain: row.fain, status: row.status, gms: row.people.GMS })), [
      { fain: 'F-1', status: 'Open', gms: ['Alice'] },
    ]);
  } finally {
    store.close();
  }
});

test('listGrants can explicitly select closed grants', () => {
  const store = new ContactStore(':memory:');
  try {
    store.db.prepare('INSERT INTO grant_record (fain, status, recipient) VALUES (?, ?, ?)').run('F-1', 'C', 'Recipient A');
    assert.deepEqual(store.listGrants({ status: ['Closed'] }).map((row) => row.fain), ['F-1']);
  } finally {
    store.close();
  }
});
