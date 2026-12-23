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
  const insertAssignment = db.prepare(
    'INSERT INTO grant_assignment (grant_id, role, name, start_date) VALUES (?, ?, ?, ?)'
  );
  insertAssignment.run(activeId, 'GMS', 'Alex Example', '2020-01-01');
  insertAssignment.run(activeId, 'GMS', 'Undated Example', '');

  const allRows = store.listGrants();
  assert.deepEqual(allRows.map((row) => row.fain), ['FAIN-A']);
  assert.deepEqual(store.listGrants({ region: 'north', gms: 'alex' }).map((row) => row.fain), ['FAIN-A']);
  assert.deepEqual(store.listGrants({ gms: 'missing' }).map((row) => row.fain), []);
  // BR-ASG-01: a person whose assignment has no dates is not an active GMS.
  assert.deepEqual(store.listGrants({ gms: 'undated' }).map((row) => row.fain), []);
});
