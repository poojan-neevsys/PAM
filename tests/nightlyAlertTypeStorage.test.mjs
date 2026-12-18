import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { ensureAlertSchema } from '../dist/nightlyAlertRefresh.js';

test('ensureAlertSchema migrates existing alert types and rows to ALERT_TYPE_ID references', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`
      CREATE TABLE GMPA_ALERT_TYPE (
        CODE TEXT PRIMARY KEY,
        NAME TEXT NOT NULL,
        SUBJECT_KIND TEXT NOT NULL
      );
      INSERT INTO GMPA_ALERT_TYPE (CODE, NAME, SUBJECT_KIND) VALUES
        ('TYPE_A', 'Type A', 'GRANT'),
        ('TYPE_B', 'Type B', 'DOCUMENT');
      CREATE TABLE GMPA_ALERT (
        ID INTEGER PRIMARY KEY AUTOINCREMENT,
        ALERT_TYPE_CODE TEXT NOT NULL,
        SUBJECT_KIND TEXT NOT NULL,
        SUBJECT_KEY TEXT NOT NULL,
        GRANT_FAIN TEXT NULL,
        RAISED_AT TEXT NOT NULL,
        UNIQUE (ALERT_TYPE_CODE, SUBJECT_KIND, SUBJECT_KEY)
      );
      INSERT INTO GMPA_ALERT (ALERT_TYPE_CODE, SUBJECT_KIND, SUBJECT_KEY, RAISED_AT)
      VALUES ('TYPE_B', 'DOCUMENT', 'DOC-1', '2026-12-16T00:00:00.000Z');
    `);

    ensureAlertSchema(db);

    const typeIds = db.prepare('SELECT CODE, ID FROM GMPA_ALERT_TYPE ORDER BY CODE').all()
      .map((row) => ({ code: String(row.CODE), id: Number(row.ID) }));
    assert.deepEqual(typeIds, [
      { code: 'TYPE_A', id: 1 },
      { code: 'TYPE_B', id: 2 },
    ]);

    const alert = db.prepare('SELECT ALERT_TYPE_ID FROM GMPA_ALERT WHERE SUBJECT_KEY = ?').get('DOC-1');
    assert.equal(Number(alert.ALERT_TYPE_ID), 2);

    const foreignKeys = db.prepare('PRAGMA foreign_key_list(GMPA_ALERT)').all()
      .map((row) => ({ table: String(row.table), from: String(row.from), to: String(row.to) }));
    assert.ok(foreignKeys.some((key) => key.table === 'GMPA_ALERT_TYPE' && key.from === 'ALERT_TYPE_ID' && key.to === 'ID'));
  } finally {
    db.close();
  }
});
