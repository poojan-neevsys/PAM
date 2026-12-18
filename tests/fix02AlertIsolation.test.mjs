import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { ContactStore } from '../dist/contactStore.js';

test('document alerts are scoped to the grant FAIN when filtering grants', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fix02-alert-scope-'));
  const dbPath = join(dir, 'alerts.sqlite');
  const store = new ContactStore(dbPath);
  try {
    const db = new DatabaseSync(dbPath);
    try {
      db.prepare('INSERT INTO grant_record (fain, recipient, status) VALUES (?, ?, ?)').run('F-1', 'Recipient One', 'O');
      db.prepare('INSERT INTO grant_record (fain, recipient, status) VALUES (?, ?, ?)').run('F-2', 'Recipient Two', 'O');
      db.exec(`
        CREATE TABLE GMPA_ALERT_TYPE (CODE TEXT PRIMARY KEY, NAME TEXT NOT NULL);
        CREATE TABLE GMPA_ALERT (
          ID INTEGER PRIMARY KEY,
          GRANT_FAIN TEXT NOT NULL,
          SUBJECT_KIND TEXT NOT NULL,
          SUBJECT_KEY TEXT NOT NULL,
          ALERT_TYPE_CODE TEXT NOT NULL,
          RAISED_AT TEXT
        );
      `);
      db.prepare('INSERT INTO GMPA_ALERT_TYPE (CODE, NAME) VALUES (?, ?)').run('D', 'Document Alert');
      db.prepare('INSERT INTO GMPA_ALERT VALUES (?, ?, ?, ?, ?, ?)').run(1, 'F-1', 'DOCUMENT', 'DOC-SHARED', 'D', '2026-01-03');
    } finally {
      db.close();
    }

    store.addDocumentBudget(1, 'DOC-SHARED', '', '');
    store.addDocumentBudget(2, 'DOC-SHARED', '', '');

    assert.deepEqual(
      store.listGrants({ alert: ['Document Alert'] }).map((grant) => grant.fain),
      ['F-1']
    );
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
