import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { ContactStore } from '../dist/contactStore.js';

test('readTransaction rejects writes and rolls them back', () => {
  const directory = mkdtempSync(join(tmpdir(), 'pam-read-transaction-'));
  const store = new ContactStore(join(directory, 'contacts.sqlite'));
  try {
    assert.throws(
      () => store['readTransaction'](() => {
        store['db'].prepare('INSERT INTO contact (name, email) VALUES (?, ?)').run('Example', 'example@example.com');
      }),
      /readonly|read-only/i
    );

    const row = store['db'].prepare('SELECT COUNT(*) AS count FROM contact').get();
    assert.equal(Number(row.count), 0);
  } finally {
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
