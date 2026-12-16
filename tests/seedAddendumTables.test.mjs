import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { createAddendumTables } from '../src/seed.ts';

test('createAddendumTables creates the addendum tables', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pam-seed-addendum-'));
  const path = join(dir, 'pam.db');
  try {
    createAddendumTables(path);
    const db = new DatabaseSync(path);
    try {
      // sqlite_sequence is SQLite's own table for AUTOINCREMENT keys, not one of the addendum tables.
      const names = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\'")
        .all()
        .map((row) => row.name)
        .sort();
      assert.deepEqual(names, ['grant_ncc', 'grant_paa', 'grant_pms_fco_line']);
    } finally {
      db.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
