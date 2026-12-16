import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { ensureUsageCaptureSchema, refreshUserLicenses } from '../dist/usageCapture.js';
import { ensureUserAccountSchema } from '../dist/userMetrics.js';

test('refreshUserLicenses replaces stale license rows with current account-group totals', () => {
  const dir = mkdtempSync(join(tmpdir(), 'st050-license-'));
  const dbPath = join(dir, 'usage.sqlite');

  try {
    const db = new DatabaseSync(dbPath);
    try {
      ensureUserAccountSchema(db);
      ensureUsageCaptureSchema(db);
      db.prepare(
        `INSERT INTO NEXUS_USER_LICENSE
           (LICENSE_GROUP, ACTIVE_USERS, INACTIVE_USERS, TOTAL_USERS, CAPTURED_AT)
         VALUES (?, ?, ?, ?, ?)`
      ).run('stale-group', 2, 1, 3, 'old');
    } finally {
      db.close();
    }

    assert.equal(refreshUserLicenses(dbPath, new Date('2026-12-16T05:00:00.000Z')), 0);

    const check = new DatabaseSync(dbPath);
    try {
      const groups = check.prepare('SELECT LICENSE_GROUP FROM NEXUS_USER_LICENSE').all()
        .map((row) => String(row.LICENSE_GROUP));
      assert.deepEqual(groups, []);
    } finally {
      check.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
