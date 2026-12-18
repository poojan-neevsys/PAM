import test from 'node:test';
import assert from 'node:assert/strict';
import { ContactStore } from '../dist/contactStore.js';

function createGrant(store) {
  const result = store.db
    .prepare("INSERT INTO grant_record (fain, status, recipient) VALUES (?, ?, ?)")
    .run('F-001', 'OPEN', 'Recipient One');
  return Number(result.lastInsertRowid);
}

test('PAM contact edits persist changed values and history records old and new values', (t) => {
  const store = new ContactStore(':memory:');
  t.after(() => store.db.close());
  const grantId = createGrant(store);
  const added = store.addRecipientContact(
    {
      name: 'Original Name',
      organization: 'Recipient One',
      jobTitle: 'Director',
      department: 'Operations',
      email: 'person@example.org',
      phone: '202-555-0100',
      roles: ['AO'],
      portalAccess: false,
      comment: 'Before',
    },
    [grantId]
  );
  assert.equal(added.ok, true);

  const result = store.updateRecipientContact('Original Name', 'person@example.org', {
    name: 'Updated Name',
    phone: '202-555-0101',
    jobTitle: 'Manager',
    department: 'Programs',
    portalAccess: true,
    comment: 'After',
    roles: ['PI/PD'],
  });
  assert.equal(result.ok, true);

  const updated = store.getEditableContact('Updated Name', 'person@example.org');
  assert.equal(updated.name, 'Updated Name');
  assert.equal(updated.phone, '(202) 555-0101');
  assert.equal(updated.jobTitle, 'Manager');
  assert.equal(updated.department, 'Programs');
  assert.equal(updated.portalAccess, true);
  assert.equal(updated.comment, 'After');
  assert.deepEqual(updated.roles, ['PI/PD']);
  const history = store.listContactHistory('person@example.org');
  assert.equal(history.length, 1);
  assert.match(history[0].event, /Name "Original Name" -> "Updated Name"/);
  assert.match(history[0].event, /Comment "Before" -> "After"/);
});

test('non-PAM contact updates change only the comment', (t) => {
  const store = new ContactStore(':memory:');
  t.after(() => store.db.close());
  const grantId = createGrant(store);
  store.db
    .prepare(
      `INSERT INTO grant_assignment
       (grant_id, role, name, phone, email, source, job_title, department, comment, portal_access)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(grantId, 'AO', 'Source Name', '555-0110', 'source@example.org', 'UPSTREAM', 'Officer', 'Finance', 'Before', 0);

  const result = store.updateRecipientContact('Source Name', 'source@example.org', {
    name: 'Changed Name',
    phone: '555-9999',
    jobTitle: 'Changed title',
    department: 'Changed department',
    portalAccess: true,
    comment: 'After',
    roles: ['PI/PD'],
  });
  assert.equal(result.ok, true);

  const row = store.db
    .prepare('SELECT name, phone, job_title AS jobTitle, department, comment, portal_access AS portal FROM grant_assignment WHERE email = ?')
    .get('source@example.org');
  assert.equal(row.name, 'Source Name');
  assert.equal(row.phone, '555-0110');
  assert.equal(row.jobTitle, 'Officer');
  assert.equal(row.department, 'Finance');
  assert.equal(row.comment, 'After');
  assert.equal(row.portal, 0);
});
