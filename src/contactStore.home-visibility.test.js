import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ContactStore } from './contactStore.ts';

function makeStore(t) {
  const dir = mkdtempSync(join(tmpdir(), 'pam-home-visibility-'));
  const store = new ContactStore(join(dir, 'test.db'));
  t.after(() => {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return store;
}

test('Home filters grants by assignment and payment requests by owner email', (t) => {
  const store = makeStore(t);
  const insertGrant = store.db.prepare('INSERT INTO grant_record (fain, recipient) VALUES (?, ?)');
  const assignedGrantId = Number(insertGrant.run('ASSIGNED', 'Assigned Recipient').lastInsertRowid);
  const otherGrantId = Number(insertGrant.run('OTHER', 'Other Recipient').lastInsertRowid);

  const insertAssignment = store.db.prepare(
    'INSERT INTO grant_assignment (grant_id, role, name, email) VALUES (?, ?, ?, ?)'
  );
  insertAssignment.run(assignedGrantId, 'GMS', 'User', ' User@Example.com ');
  insertAssignment.run(otherGrantId, 'GMS', 'Other', 'other@example.com');

  const insertRequest = store.db.prepare(
    'INSERT INTO payment_request (grant_id, request_number, received_date) VALUES (?, ?, ?)'
  );
  insertRequest.run(assignedGrantId, 'PA-00000001-20260101', '2026-01-01');
  insertRequest.run(otherGrantId, 'PA-00000002-20260102', '2026-01-02');

  store.db.exec(`
    CREATE TABLE PAM_WF_PAYMENT_REQUEST (
      ID INTEGER PRIMARY KEY,
      REQUEST_REF TEXT NOT NULL,
      STATUS TEXT NOT NULL DEFAULT '',
      ASSIGNED_EMAILS TEXT NOT NULL DEFAULT '',
      REQUESTED_AMOUNT TEXT NOT NULL DEFAULT '',
      REQUEST_REASON TEXT NOT NULL DEFAULT '',
      OTHER_DETAIL TEXT NOT NULL DEFAULT '',
      SUBACCOUNT_NUMBER TEXT NOT NULL DEFAULT '',
      PAYEE_ACCOUNT_NUMBER TEXT NOT NULL DEFAULT '',
      DUE_AT TEXT NOT NULL DEFAULT ''
    )
  `);
  const insertWorkflow = store.db.prepare(
    'INSERT INTO PAM_WF_PAYMENT_REQUEST (REQUEST_REF, ASSIGNED_EMAILS) VALUES (?, ?)'
  );
  insertWorkflow.run('PA-00000001-20260101', 'other@example.com');
  insertWorkflow.run('PA-00000002-20260102', ' User@Example.com ');

  assert.deepEqual(store.listAssignedGrants('user@example.com').map((row) => row.fain), ['ASSIGNED']);
  assert.deepEqual(
    store.listAssignedPaymentRequests(' USER@example.com ').map((row) => row.requestNumber),
    ['PA-00000002-20260102']
  );
  assert.deepEqual(store.listAssignedPaymentRequests(' ').map((row) => row.requestNumber), []);
});

test('unscoped payment-request page reads retain requests and grant lines assigned to others', (t) => {
  const store = makeStore(t);
  const insertGrant = store.db.prepare('INSERT INTO grant_record (fain, recipient) VALUES (?, ?)');
  const firstGrantId = Number(insertGrant.run('FIRST', 'First Recipient').lastInsertRowid);
  const secondGrantId = Number(insertGrant.run('SECOND', 'Second Recipient').lastInsertRowid);
  const insertRequest = store.db.prepare(
    'INSERT INTO payment_request (grant_id, request_number, received_date) VALUES (?, ?, ?)'
  );
  insertRequest.run(firstGrantId, 'PA-00000003-20260103', '2026-01-03');
  insertRequest.run(secondGrantId, 'PA-00000003-20260103', '2026-01-03');

  assert.deepEqual(
    store.listAllPaymentRequestQueue().map((row) => row.requestNumber),
    ['PA-00000003-20260103']
  );
  assert.deepEqual(
    store.listAllPaymentRequestGrants('PA-00000003-20260103').map((row) => row.fain),
    ['FIRST', 'SECOND']
  );
});
