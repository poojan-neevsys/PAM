import test from 'node:test';
import assert from 'node:assert/strict';
import { ContactStore } from '../dist/contactStore.js';

test('editing a non-PAM contact records old and new comment values in history', (t) => {
  const store = new ContactStore(':memory:');
  t.after(() => store.db.close());

  const grant = store.db
    .prepare("INSERT INTO grant_record (fain, status, recipient) VALUES (?, ?, ?)")
    .run('F-001', 'OPEN', 'Recipient One');
  store.db
    .prepare(
      `INSERT INTO grant_assignment
       (grant_id, role, name, email, source, comment)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(Number(grant.lastInsertRowid), 'AO', 'Source Name', 'source@example.org', 'UPSTREAM', 'Before');

  const result = store.updateRecipientContact('Source Name', 'source@example.org', {
    name: 'Source Name',
    phone: '',
    jobTitle: '',
    department: '',
    portalAccess: false,
    comment: 'After',
  });

  assert.equal(result.ok, true);
  const history = store.listContactHistory('source@example.org');
  assert.equal(history.length, 1);
  assert.match(history[0].event, /Comment "Before" -> "After"/);
});
