import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ContactStore } from '../dist/contactStore.js';

function makeStore(t) {
  const dir = mkdtempSync(join(tmpdir(), 'pam-home-test-'));
  const store = new ContactStore(join(dir, 'test.db'));
  t.after(() => {
    store.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return store;
}

function addGrant(store, fain) {
  const result = store.db
    .prepare('INSERT INTO grant_record (fain, recipient) VALUES (?, ?)')
    .run(fain, `Recipient ${fain}`);
  return Number(result.lastInsertRowid);
}

test('assigned payment requests are scoped to the user and ordered newest first', (t) => {
  const store = makeStore(t);
  const ownGrant = addGrant(store, 'OWN');
  const otherGrant = addGrant(store, 'OTHER');
  store.db.prepare(
    'INSERT INTO grant_assignment (grant_id, role, name, email) VALUES (?, ?, ?, ?)'
  ).run(ownGrant, 'GMS', 'Alice', ' Alice@Example.com ');
  store.db.prepare(
    'INSERT INTO grant_assignment (grant_id, role, name, email) VALUES (?, ?, ?, ?)'
  ).run(otherGrant, 'GMS', 'Bob', 'bob@example.com');
  const insert = store.db.prepare(
    'INSERT INTO payment_request (grant_id, request_number, received_date) VALUES (?, ?, ?)'
  );
  insert.run(ownGrant, 'OLD', '2026-01-01');
  insert.run(ownGrant, 'NEW', '2026-02-01');
  insert.run(otherGrant, 'NOT-OWN', '2026-03-01');
  // AB#ST-029 (PERM-26): requests are scoped by the request's owner emails (the MPA workflow record), not by grant assignments.
  store.db.exec(`
    CREATE TABLE PAM_WF_PAYMENT_REQUEST (
      ID INTEGER PRIMARY KEY,
      REQUEST_REF TEXT NOT NULL,
      STATUS TEXT NOT NULL DEFAULT '',
      ASSIGNED_EMAILS TEXT NOT NULL DEFAULT '',
      RECEIVED_AT TEXT NOT NULL
    )
  `);
  // AB#FIX-01: the workflow record is the only source of requests; its RECEIVED_AT gives the newest-first order.
  const owners = store.db.prepare('INSERT INTO PAM_WF_PAYMENT_REQUEST (REQUEST_REF, ASSIGNED_EMAILS, RECEIVED_AT) VALUES (?, ?, ?)');
  owners.run('OLD', ' Alice@Example.com ', '2026-01-01T12:00:00.000Z');
  owners.run('NEW', 'someone@example.com; alice@example.com', '2026-02-01T12:00:00.000Z');
  owners.run('NOT-OWN', 'bob@example.com', '2026-03-01T12:00:00.000Z');

  const requests = store.listAssignedPaymentRequests('alice@example.com');
  assert.deepEqual(requests.map((r) => r.requestNumber), ['NEW', 'OLD']);
  assert.deepEqual(store.listAssignedPaymentRequests('   ').map((r) => r.requestNumber), []);
});

test('PAM notes are added only to unique grants assigned to the user', (t) => {
  const store = makeStore(t);
  const ownGrant = addGrant(store, 'OWN');
  const otherGrant = addGrant(store, 'OTHER');
  store.db.prepare(
    'INSERT INTO grant_assignment (grant_id, role, name, email) VALUES (?, ?, ?, ?)'
  ).run(ownGrant, 'GMS', 'Alice', 'alice@example.com');
  store.db.prepare(
    'INSERT INTO grant_assignment (grant_id, role, name, email) VALUES (?, ?, ?, ?)'
  ).run(otherGrant, 'GMS', 'Bob', 'bob@example.com');

  const added = store.addPamNote('alice@example.com', [ownGrant, otherGrant, ownGrant], 'Follow up', 'Review');
  const notes = store.db.prepare('SELECT grant_id AS grantId, note, tag FROM grant_note ORDER BY id').all();
  assert.equal(added, 1);
  assert.deepEqual(notes.map((n) => [Number(n.grantId), n.note, n.tag]), [[ownGrant, 'Follow up', 'Review']]);
});
