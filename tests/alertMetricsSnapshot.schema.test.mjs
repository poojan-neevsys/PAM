import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { ensureAlertMetricSchema } from '../src/alertMetricsSnapshot.ts';

test('ensureAlertMetricSchema adds CAPTURED_AT to an existing MPA metric table', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`
      CREATE TABLE GMPA_MPA_METRIC (
        METRIC_DATE TEXT NOT NULL,
        MPA_METRIC_CODE TEXT NOT NULL,
        STATUS TEXT NOT NULL,
        METRIC_COUNT INTEGER NOT NULL,
        PRIMARY KEY (METRIC_DATE, MPA_METRIC_CODE, STATUS)
      );
    `);

    ensureAlertMetricSchema(db);

    const columns = db.prepare('PRAGMA table_info(GMPA_MPA_METRIC)').all().map((row) => row.name);
    assert.ok(columns.includes('CAPTURED_AT'));
    const decisionTable = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get('GMPA_MPA_DECISION');
    assert.equal(decisionTable?.name, 'GMPA_MPA_DECISION');
  } finally {
    db.close();
  }
});
