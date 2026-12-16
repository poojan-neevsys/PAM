import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { replaceTableFromStaging } from '../dist/nightlyChain.js';

test('replaceTableFromStaging replaces the table contents and reports the rows written', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('CREATE TABLE RECORDS (ID INTEGER, NAME TEXT)');
    db.prepare('INSERT INTO RECORDS (ID, NAME) VALUES (?, ?)').run(1, 'old');

    const written = replaceTableFromStaging(
      db,
      'RECORDS',
      ['ID', 'NAME'],
      [[2, 'new'], [3, 'also new']],
      () => {}
    );

    const rows = db.prepare('SELECT ID, NAME FROM RECORDS ORDER BY ID').all()
      .map((row) => [row.ID, row.NAME]);
    assert.equal(written, 2);
    assert.deepEqual(rows, [[2, 'new'], [3, 'also new']]);
  } finally {
    db.close();
  }
});

test('replaceTableFromStaging preserves live rows when validation fails', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('CREATE TABLE RECORDS (ID INTEGER, NAME TEXT)');
    db.prepare('INSERT INTO RECORDS (ID, NAME) VALUES (?, ?)').run(1, 'existing');

    assert.throws(
      () => replaceTableFromStaging(
        db,
        'RECORDS',
        ['ID', 'NAME'],
        [[2, 'invalid']],
        () => { throw new Error('Invalid load'); }
      ),
      /Invalid load/
    );

    const rows = db.prepare('SELECT ID, NAME FROM RECORDS ORDER BY ID').all()
      .map((row) => [row.ID, row.NAME]);
    assert.deepEqual(rows, [[1, 'existing']]);
  } finally {
    db.close();
  }
});
