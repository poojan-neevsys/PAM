import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { recordSignInEvent } from '../dist/signIn.js';
import { recordUserActivity } from '../dist/userActivity.js';

function withTempDb(run) {
  const dir = mkdtempSync(join(tmpdir(), 'pam-st011-'));
  try {
    run(join(dir, 'usage.db'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('sign-in and sign-out events are persisted with their user, outcome, and timestamp', () => {
  withTempDb((dbPath) => {
    recordSignInEvent(dbPath, 'sign_in', 'success', 'person@example.test', new Date('2026-01-02T03:04:05.000Z'));
    recordSignInEvent(dbPath, 'sign_out', 'success', 'person@example.test', new Date('2026-01-02T04:05:06.000Z'));

    const db = new DatabaseSync(dbPath);
    try {
      const rows = db
        .prepare('SELECT event, result, user_email, occurred_at FROM pam_login_event ORDER BY id')
        .all()
        .map((row) => [row.event, row.result, row.user_email, row.occurred_at]);
      assert.deepEqual(rows, [
        ['sign_in', 'success', 'person@example.test', '2026-01-02T03:04:05.000Z'],
        ['sign_out', 'success', 'person@example.test', '2026-01-02T04:05:06.000Z'],
      ]);
    } finally {
      db.close();
    }
  });
});

test('a page visit is persisted as user activity with its detail and timestamp', () => {
  withTempDb((dbPath) => {
    recordUserActivity(dbPath, 'page_visit', '/home', 'person@example.test', new Date('2026-01-03T05:06:07.000Z'));

    const db = new DatabaseSync(dbPath);
    try {
      const rows = db
        .prepare('SELECT activity, detail, user_email, occurred_at FROM pam_user_activity')
        .all()
        .map((row) => [row.activity, row.detail, row.user_email, row.occurred_at]);
      assert.deepEqual(rows, [['page_visit', '/home', 'person@example.test', '2026-01-03T05:06:07.000Z']]);
    } finally {
      db.close();
    }
  });
});
