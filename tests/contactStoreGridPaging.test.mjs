import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { ContactStore } from '../dist/contactStore.js';

test('listGrantsPage returns the requested ordered page and total matching rows', () => {
  const directory = mkdtempSync(join(tmpdir(), 'pam-grid-page-'));
  const store = new ContactStore(join(directory, 'contacts.sqlite'));
  try {
    const insert = store['db'].prepare('INSERT INTO grant_record (fain, status) VALUES (?, ?)');
    insert.run('C-003', 'O');
    insert.run('A-001', 'O');
    insert.run('B-002', 'O');

    const page = store.listGrantsPage({}, { limit: 1, offset: 1 });
    assert.deepEqual(page.rows.map((row) => row.fain), ['B-002']);
    assert.equal(page.total, 3);
  } finally {
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
