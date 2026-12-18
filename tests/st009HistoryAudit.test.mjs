import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ContactStore } from '../dist/contactStore.js';

test('recipient contact edit history stores actor, time, record, and old/new values', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pam-st009-'));
  const store = new ContactStore(join(dir, 'pam.db'));
  try {
    store.db.prepare(
      'INSERT INTO contact (name, email, organization, first_name, last_name) VALUES (?, ?, ?, ?, ?)'
    ).run('Alice Example', 'alice@example.gov', 'Recipient Org', 'Alice', 'Example');

    const result = store.updateRecipientContact(
      'Alice Example',
      'alice@example.gov',
      {
        name: 'Alice Example',
        phone: '',
        jobTitle: '',
        department: '',
        portalAccess: false,
        comment: 'Updated comment',
      },
      'Reviewer'
    );

    assert.equal(result.ok, true);
    const rows = store.db.prepare(
      'SELECT name, email, event, created_at AS createdAt, user_name AS userName, field, old_value AS oldValue, new_value AS newValue FROM contact_history'
    ).all();
    assert.equal(rows.length, 1);
    const row = rows[0];
    assert.equal(row.name, 'Alice Example');
    assert.equal(row.email, 'alice@example.gov');
    assert.equal(row.userName, 'Reviewer');
    assert.equal(row.field, 'Comment');
    assert.equal(row.oldValue, 'Comment: ');
    assert.equal(row.newValue, 'Comment: Updated comment');
    assert.equal(typeof row.createdAt, 'string');
    assert.notEqual(row.createdAt, '');
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
