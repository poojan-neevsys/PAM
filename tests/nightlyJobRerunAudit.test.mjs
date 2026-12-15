import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { auditJobRerun } from '../dist/nightlyChain.js';

test('auditJobRerun records the job, outcome, actor, and timestamp', () => {
  const directory = mkdtempSync(join(tmpdir(), 'pam-job-rerun-audit-'));
  const dbPath = join(directory, 'audit.db');
  const at = new Date('2026-12-15T12:34:56.000Z');

  try {
    auditJobRerun(dbPath, 'ALERT_REFRESH', 'admin@example.org', false, at);
    const db = new DatabaseSync(dbPath);
    try {
      const row = db.prepare(
        'SELECT job_code, success, rerun_by, rerun_at FROM PAM_JOB_RERUN_AUDIT'
      ).get();
      assert.deepEqual(
        row && {
          jobCode: row.job_code,
          success: row.success,
          rerunBy: row.rerun_by,
          rerunAt: row.rerun_at,
        },
        {
          jobCode: 'ALERT_REFRESH',
          success: 0,
          rerunBy: 'admin@example.org',
          rerunAt: at.toISOString(),
        }
      );
    } finally {
      db.close();
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
