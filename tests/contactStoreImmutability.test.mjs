import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { ContactStore } from '../dist/contactStore.js';

function makeStore(setup) {
  const dir = mkdtempSync(join(tmpdir(), 'pam-log-immutability-'));
  const path = join(dir, 'pam.sqlite');
  if (setup) {
    const db = new DatabaseSync(path);
    setup(db);
    db.close();
  }
  const store = new ContactStore(path);
  return {
    store,
    cleanup() {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test('event history cannot be edited, including its email link', () => {
  const { store, cleanup } = makeStore();
  try {
    store.recordEvent({
      recordType: 'grant',
      recordId: 'g-1',
      eventTypeId: 9,
      eventType: 'Change',
    });

    assert.throws(
      () => store.db.prepare('UPDATE event_log SET email_id = 42 WHERE id = 1').run(),
      /cannot be changed/i,
    );
    assert.equal(store.db.prepare('SELECT email_id FROM event_log WHERE id = 1').get().email_id, 0);
  } finally {
    cleanup();
  }
});

test('received email and intake workflow history rows cannot be edited or deleted', () => {
  const { store, cleanup } = makeStore((db) => {
    db.exec('CREATE TABLE PAM_EMAIL_RECEIVED (ID INTEGER PRIMARY KEY, SUBJECT TEXT NOT NULL)');
    db.exec('CREATE TABLE PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (ID INTEGER PRIMARY KEY, EVENT_TYPE TEXT NOT NULL)');
  });
  try {
    for (const table of ['PAM_EMAIL_RECEIVED', 'PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY']) {
      store.db.prepare(`INSERT INTO ${table} (ID, ${table === 'PAM_EMAIL_RECEIVED' ? 'SUBJECT' : 'EVENT_TYPE'}) VALUES (1, 'original')`).run();
      assert.throws(() => store.db.prepare(`UPDATE ${table} SET ${table === 'PAM_EMAIL_RECEIVED' ? 'SUBJECT' : 'EVENT_TYPE'} = 'changed' WHERE ID = 1`).run());
      assert.throws(() => store.db.prepare(`DELETE FROM ${table} WHERE ID = 1`).run());
      assert.equal(store.db.prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE ID = 1`).get().count, 1);
    }
  } finally {
    cleanup();
  }
});
