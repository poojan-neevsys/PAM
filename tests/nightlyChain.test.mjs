import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { runNightlyChain, replaceTableFromStaging } = require('../dist/nightlyChain.js');

async function withTempDirectory(run) {
  const directory = await mkdtemp(join(tmpdir(), 'nightly-chain-test-'));
  try {
    await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test('runNightlyChain logs completed and failed steps and stops after a failure', async () => {
  await withTempDirectory(async (directory) => {
    const dbPath = join(directory, 'chain.db');
    let clockCall = 0;
    const clock = () => new Date(Date.UTC(2026, 0, 1, 0, 0, clockCall++));
    let laterStepRan = false;

    const result = await runNightlyChain(dbPath, [
      { code: 'FIRST', name: 'First', scheduledAt: '23:00', run: () => ({ rows: 2 }) },
      { code: 'SECOND', name: 'Second', scheduledAt: '00:00', run: () => { throw new Error('load failed'); } },
      { code: 'THIRD', name: 'Third', scheduledAt: '00:30', run: () => { laterStepRan = true; return {}; } },
    ], clock);

    assert.deepEqual(result, { completed: ['FIRST'], failedJob: 'SECOND' });
    assert.equal(laterStepRan, false);

    const db = new DatabaseSync(dbPath);
    try {
      const rows = db.prepare('SELECT JOB_CODE, SUCCESS, COUNTS, START_TIME, END_TIME FROM UPV2_LOG_DATASYNC ORDER BY ID')
        .all()
        .map((row) => [row.JOB_CODE, row.SUCCESS, row.COUNTS, row.START_TIME, row.END_TIME]);
      assert.equal(rows.length, 2);
      assert.deepEqual(rows.map((row) => row.slice(0, 2)), [['FIRST', 1], ['SECOND', 0]]);
      assert.deepEqual(JSON.parse(rows[0][2]), { rows: 2 });
      assert.equal(typeof rows[0][3], 'string');
      assert.equal(typeof rows[0][4], 'string');
      assert.equal(rows[1][2], null);
    } finally {
      db.close();
    }
  });
});

test('replaceTableFromStaging retains live rows when validation fails', async () => {
  await withTempDirectory(async (directory) => {
    const db = new DatabaseSync(join(directory, 'staging.db'));
    try {
      db.exec('CREATE TABLE LIVE (VALUE TEXT NOT NULL)');
      db.prepare('INSERT INTO LIVE (VALUE) VALUES (?)').run('prior');

      assert.throws(() => replaceTableFromStaging(
        db,
        'LIVE',
        ['VALUE'],
        [['replacement']],
        () => { throw new Error('invalid refresh'); }
      ), /invalid refresh/);

      const values = db.prepare('SELECT VALUE FROM LIVE ORDER BY VALUE').all().map((row) => row.VALUE);
      assert.deepEqual(values, ['prior']);
      const stagingTable = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'LIVE_STAGING'").get();
      assert.equal(stagingTable, undefined);
    } finally {
      db.close();
    }
  });
});
