import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { replaceTableFromStaging } from '../dist/nightlyChain.js';

test('full refresh preserves manually defined rows and replaces other rows', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`
      CREATE TABLE GRANT_ASSIGNMENT (
        ID INTEGER PRIMARY KEY,
        NAME TEXT NOT NULL,
        IS_MANUALLY_DEFINED INTEGER NOT NULL DEFAULT 0
      );
      INSERT INTO GRANT_ASSIGNMENT VALUES (1, 'manual assignment', 1);
      INSERT INTO GRANT_ASSIGNMENT VALUES (2, 'stale assignment', 0);
    `);

    const count = replaceTableFromStaging(
      db,
      'GRANT_ASSIGNMENT',
      ['ID', 'NAME', 'IS_MANUALLY_DEFINED'],
      [[3, 'upstream assignment', 0]],
      () => {}
    );

    const rows = db
      .prepare('SELECT ID AS id, NAME AS name, IS_MANUALLY_DEFINED AS manuallyDefined FROM GRANT_ASSIGNMENT ORDER BY ID')
      .all()
      .map((row) => ({ id: Number(row.id), name: String(row.name), manuallyDefined: Number(row.manuallyDefined) }));

    assert.equal(count, 1);
    assert.deepEqual(rows, [
      { id: 1, name: 'manual assignment', manuallyDefined: 1 },
      { id: 3, name: 'upstream assignment', manuallyDefined: 0 },
    ]);
  } finally {
    db.close();
  }
});
