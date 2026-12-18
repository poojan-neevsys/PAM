import test from 'node:test';
import assert from 'node:assert/strict';
import { ContactStore } from '../dist/contactStore.js';

test('listGrants excludes closed grants and applies text and role filters', () => {
  const store = new ContactStore(':memory:');
  const db = store.db;
  const insertGrant = db.prepare(
    'INSERT INTO grant_record (fain, status, region, grant_program, program_office) VALUES (?, ?, ?, ?, ?)'
  );
  const activeId = Number(insertGrant.run('FAIN-A', ' active ', 'North', 'Program One', 'Office A').lastInsertRowid);
  insertGrant.run('FAIN-C', ' closed ', 'North', 'Program One', 'Office A');
  db.prepare(
    'INSERT INTO grant_assignment (grant_id, role, name) VALUES (?, ?, ?)'
  ).run(activeId, 'GMS', 'Alex Example');

  const allRows = store.listGrants();
  assert.deepEqual(allRows.map((row) => row.fain), ['FAIN-A']);
  assert.deepEqual(store.listGrants({ region: 'north', gms: 'alex' }).map((row) => row.fain), ['FAIN-A']);
  assert.deepEqual(store.listGrants({ gms: 'missing' }).map((row) => row.fain), []);
});
