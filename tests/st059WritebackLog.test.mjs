import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ContactStore } from '../dist/contactStore.js';

test('logWritebackError writes the error details to the admin writeback log', () => {
  const dir = mkdtempSync(join(tmpdir(), 'st059-'));
  const path = join(dir, 'pam.db');
  const store = new ContactStore(path);
  try {
    store.logWritebackError(27, 2, 'upstream rejected assignment');

    const db = new DatabaseSync(path);
    try {
      const row = db.prepare(
        'SELECT GRANT_ID AS grantId, ATTEMPT AS attempt, MESSAGE AS message, CREATED_AT AS createdAt FROM UPV2_ADMIN_WRITEBACK_ERROR_LOG'
      ).get();
      assert.equal(row.grantId, 27);
      assert.equal(row.attempt, 2);
      assert.equal(row.message, 'upstream rejected assignment');
      assert.equal(typeof row.createdAt, 'string');
      assert.notEqual(row.createdAt, '');
    } finally {
      db.close();
    }
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});