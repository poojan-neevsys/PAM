import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { replaceTableFromStaging } from '../src/nightlyChain.ts';

test('replaceTableFromStaging accepts lowercase table and column names', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('CREATE TABLE lower_case_table (item_id INTEGER, item_value TEXT)');
    db.prepare('INSERT INTO lower_case_table VALUES (?, ?)').run(1, 'old');

    const written = replaceTableFromStaging(
      db,
      'lower_case_table',
      ['item_id', 'item_value'],
      [[2, 'new']],
      () => {}
    );

    const rows = db.prepare('SELECT item_id, item_value FROM lower_case_table').all()
      .map((row) => [Number(row.item_id), String(row.item_value)]);
    assert.equal(written, 1);
    assert.deepEqual(rows, [[2, 'new']]);
  } finally {
    db.close();
  }
});
