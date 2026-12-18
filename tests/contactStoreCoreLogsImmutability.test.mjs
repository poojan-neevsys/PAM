import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ContactStore } from '../dist/contactStore.js';

function makeStore() {
  const dir = mkdtempSync(join(tmpdir(), 'pam-core-log-immutability-'));
  const store = new ContactStore(join(dir, 'pam.sqlite'));
  return {
    store,
    cleanup() {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test('core history and sent-email log rows refuse updates and deletes', () => {
  const { store, cleanup } = makeStore();
  try {
    store.db.prepare("INSERT INTO grant_history (grant_id, event, created_at) VALUES (1, 'original', '2026-01-01')").run();
    store.db.prepare("INSERT INTO contact_history (name, email, event, created_at) VALUES ('A', 'a@example.test', 'original', '2026-01-01')").run();
    store.db.prepare("INSERT INTO pam_email_sent (sender_name, sender_email, to_addresses, subject, template_type, sent_at) VALUES ('A', 'a@example.test', 'b@example.test', 'original', 'template', '2026-01-01')").run();
    store.db.prepare("INSERT INTO pam_email_sent_attachment (email_sent_id, file_name, content_type, size_bytes, content) VALUES (1, 'original.txt', 'text/plain', 1, X'41')").run();

    const entries = [
      { table: 'grant_history', column: 'event', value: 'original' },
      { table: 'contact_history', column: 'event', value: 'original' },
      { table: 'pam_email_sent', column: 'subject', value: 'original' },
      { table: 'pam_email_sent_attachment', column: 'file_name', value: 'original.txt' },
    ];
    for (const entry of entries) {
      assert.throws(
        () => store.db.prepare(`UPDATE ${entry.table} SET ${entry.column} = 'changed' WHERE id = 1`).run(),
        /cannot be changed/i,
      );
      assert.throws(
        () => store.db.prepare(`DELETE FROM ${entry.table} WHERE id = 1`).run(),
        /cannot be deleted/i,
      );
      assert.equal(
        store.db.prepare(`SELECT ${entry.column} AS value FROM ${entry.table} WHERE id = 1`).get().value,
        entry.value,
      );
    }
  } finally {
    cleanup();
  }
});
