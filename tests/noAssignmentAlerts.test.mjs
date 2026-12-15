import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { ALERT_RULES } from '../dist/nightlyAlertRefresh.js';

test('missing-role alerts are separate, account for active assignments, and exclude closed grants', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`
      CREATE TABLE grant_record (id INTEGER PRIMARY KEY, fain TEXT NOT NULL, status TEXT);
      CREATE TABLE grant_assignment (
        grant_id INTEGER NOT NULL,
        role TEXT,
        name TEXT,
        start_date TEXT,
        end_date TEXT
      );
      INSERT INTO grant_record (id, fain, status) VALUES
        (1, 'F1', 'ACTIVE'),
        (2, 'F2', 'CLOSED'),
        (3, 'F3', 'PENDING');
      INSERT INTO grant_assignment (grant_id, role, name, start_date, end_date)
        VALUES (1, 'GMS', 'Assigned person', '2020-01-01', '2099-12-31');
    `);

    const now = new Date('2025-06-15T12:00:00.000Z');
    const expectedByCode = new Map([
      ['NO_GMS', ['F3']],
      ['NO_GMO', ['F1', 'F3']],
      ['NO_PO', ['F1', 'F3']],
      ['NO_PAO', ['F1', 'F3']],
    ]);

    for (const rule of ALERT_RULES.filter((candidate) => expectedByCode.has(candidate.code))) {
      const actual = rule.evaluate(db, now).map((candidate) => candidate.subjectKey);
      assert.deepEqual(actual, expectedByCode.get(rule.code), `${rule.code} candidates`);
    }
  } finally {
    db.close();
  }
});
