import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { ContactStore } from '../dist/contactStore.js';

test('active nightly alerts are returned for Home, grant counts, and document reports', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fix02-alerts-'));
  const dbPath = join(dir, 'alerts.sqlite');
  const store = new ContactStore(dbPath);
  try {
    const db = new DatabaseSync(dbPath);
    try {
      db.prepare("INSERT INTO grant_record (fain, recipient, status) VALUES (?, ?, ?)").run('F-1', 'Recipient', 'O');
      db.prepare("INSERT INTO grant_assignment (grant_id, role, name, email) VALUES (1, 'GMS', 'User', 'user@example.test')").run();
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
      db.prepare('INSERT INTO GMPA_ALERT_TYPE (CODE, NAME) VALUES (?, ?)').run('G', 'Grant Alert');
      db.prepare('INSERT INTO GMPA_ALERT_TYPE (CODE, NAME) VALUES (?, ?)').run('D', 'Document Alert');
      db.prepare('INSERT INTO GMPA_ALERT VALUES (?, ?, ?, ?, ?, ?)').run(1, 'F-1', 'GRANT', 'F-1', 'G', '2026-01-02');
      db.prepare('INSERT INTO GMPA_ALERT VALUES (?, ?, ?, ?, ?, ?)').run(2, 'F-1', 'SF425', 'DOC-1', 'D', '2026-01-03');
    } finally {
      db.close();
    }

    store.addDocumentBudget(1, 'DOC-1', '', '');
    store.addFfrReport(1, {
      documentNumber: 'DOC-1',
      reportingPeriod: '',
      reportingFrequency: '',
      dueDate: '',
    });

    assert.deepEqual(
      store.listActiveGrantAlerts().map((row) => row.alert).sort(),
      ['Document Alert', 'Grant Alert']
    );
    assert.deepEqual(
      store.listAssignedGrants('user@example.test')[0].alerts.sort(),
      ['Document Alert', 'Grant Alert']
    );
    assert.deepEqual(store.listFfrReports(1)[0].alerts, ['Document Alert']);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
