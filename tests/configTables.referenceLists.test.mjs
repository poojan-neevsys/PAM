import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addReferenceRows, readReferenceList, readReferenceLists, readReferencePairs } from '../src/configTables.ts';

test('reference list helpers add and read ordered list values and pairs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pam-reference-lists-'));
  const dbPath = join(dir, 'test.db');
  try {
    addReferenceRows(dbPath, 'region', [
      { key: 'west', value: 'West', sortOrder: 2 },
      { key: 'east', value: 'East', sortOrder: 1 },
    ]);
    addReferenceRows(dbPath, 'alert-type-area', [
      { key: 'PmtReq Overdue', value: 'Payment Request', sortOrder: 1 },
    ]);

    assert.deepEqual(readReferenceList(dbPath, 'region'), ['East', 'West']);
    assert.deepEqual(readReferenceLists(dbPath, ['region', 'missing']), {
      region: ['East', 'West'],
      missing: [],
    });
    assert.deepEqual(readReferencePairs(dbPath, 'alert-type-area'), [
      { key: 'PmtReq Overdue', value: 'Payment Request' },
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
