import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { replaceTableFromStaging } from '../dist/nightlyChain.js';

function readRows(db) {
  return db.prepare('SELECT id, name FROM GRANTS ORDER BY id').all().map((row) => ({
    id: Number(row.id),
    name: String(row.name),
  }));
}

test('full refresh replaces table contents without duplicating rows on rerun', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec("CREATE TABLE GRANTS (id INTEGER PRIMARY KEY, name TEXT NOT NULL); INSERT INTO GRANTS VALUES (1, 'old')");
    const rows = [[2, 'new'], [3, 'other']];
    const validateRows = () => {};

    assert.equal(replaceTableFromStaging(db, 'GRANTS', ['id', 'name'], rows, validateRows), 2);
    assert.equal(replaceTableFromStaging(db, 'GRANTS', ['id', 'name'], rows, validateRows), 2);
    assert.deepEqual(readRows(db), [{ id: 2, name: 'new' }, { id: 3, name: 'other' }]);
  } finally {
    db.close();
  }
});

test('a failed full-refresh validation leaves the last good table contents unchanged', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec("CREATE TABLE GRANTS (id INTEGER PRIMARY KEY, name TEXT NOT NULL); INSERT INTO GRANTS VALUES (1, 'last good')");

    assert.throws(
      () => replaceTableFromStaging(db, 'GRANTS', ['id', 'name'], [[2, 'invalid']], () => {
        throw new Error('invalid feed');
      }),
      /invalid feed/
    );
    assert.deepEqual(readRows(db), [{ id: 1, name: 'last good' }]);
  } finally {
    db.close();
  }
});
