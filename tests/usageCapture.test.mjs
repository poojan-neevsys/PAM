import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { captureDailyUsage } from '../dist/usageCapture.js';
import { recordUserAccount } from '../dist/userMetrics.js';

test('daily usage capture copies source rows, captures membership changes, refreshes licenses, and avoids duplicates', () => {
  const directory = mkdtempSync(join(tmpdir(), 'pam-usage-capture-'));
  const dbPath = join(directory, 'pam.db');

  try {
    const db = new DatabaseSync(dbPath);
    try {
      db.exec(`
        CREATE TABLE pam_login_event (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          event TEXT NOT NULL,
          result TEXT NOT NULL,
          user_email TEXT NOT NULL,
          occurred_at TEXT NOT NULL
        );
        CREATE TABLE pam_user_activity (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          activity TEXT NOT NULL,
          detail TEXT NOT NULL,
          user_email TEXT NOT NULL,
          occurred_at TEXT NOT NULL,
          environment TEXT NOT NULL DEFAULT '',
          site_url_stub TEXT NOT NULL DEFAULT ''
        );
        CREATE TABLE pam_user_account_group (
          user_email TEXT NOT NULL,
          license_group TEXT NOT NULL,
          status TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (user_email, license_group)
        );
      `);
      db.prepare('INSERT INTO pam_login_event (event, result, user_email, occurred_at) VALUES (?, ?, ?, ?)').run(
        'sign_in', 'success', 'user@example.test', '2026-12-15T09:00:00.000Z'
      );
      db.prepare('INSERT INTO pam_login_event (event, result, user_email, occurred_at) VALUES (?, ?, ?, ?)').run(
        'sign_out', 'success', 'user@example.test', '2026-12-15T10:00:00.000Z'
      );
      db.prepare('INSERT INTO pam_user_activity (activity, detail, user_email, occurred_at, environment, site_url_stub) VALUES (?, ?, ?, ?, ?, ?)').run(
        'page_visit', '/home', 'user@example.test', '2026-12-15T09:01:00.000Z', 'test', '/'
      );
      db.prepare('INSERT INTO pam_user_activity (activity, detail, user_email, occurred_at, environment, site_url_stub) VALUES (?, ?, ?, ?, ?, ?)').run(
        'record_visit', '/grants/42', 'user@example.test', '2026-12-15T09:02:00.000Z', 'test', '/'
      );
    } finally {
      db.close();
    }

    const now = new Date('2026-12-15T12:00:00.000Z');
    recordUserAccount(dbPath, 'user@example.test', ['group-a'], true, now);
    assert.deepEqual(captureDailyUsage(dbPath, now), { logins: 2, activity: 2, management: 1, licenseGroups: 1 });

    const resultDb = new DatabaseSync(dbPath);
    try {
      const logins = resultDb.prepare('SELECT EVENT, USER_EMAIL FROM NEXUS_USER_LOGIN ORDER BY SOURCE_ID').all();
      assert.deepEqual(logins.map((row) => [row.EVENT, row.USER_EMAIL]), [
        ['sign_in', 'user@example.test'],
        ['sign_out', 'user@example.test'],
      ]);

      const activities = resultDb.prepare('SELECT ACTIVITY, DETAIL FROM NEXUS_USER_ACTIVITY ORDER BY SOURCE_ID').all();
      assert.deepEqual(activities.map((row) => [row.ACTIVITY, row.DETAIL]), [
        ['page_visit', '/home'],
        ['record_visit', '/grants/42'],
      ]);

      const management = resultDb.prepare('SELECT USER_EMAIL, LICENSE_GROUP, CHANGE_TYPE FROM NEXUS_USER_MANAGEMENT').get();
      assert.deepEqual([management.USER_EMAIL, management.LICENSE_GROUP, management.CHANGE_TYPE], [
        'user@example.test', 'group-a', 'added'
      ]);

      const license = resultDb.prepare('SELECT LICENSE_GROUP, ACTIVE_USERS, INACTIVE_USERS, TOTAL_USERS FROM NEXUS_USER_LICENSE').get();
      assert.deepEqual(
        [license.LICENSE_GROUP, license.ACTIVE_USERS, license.INACTIVE_USERS, license.TOTAL_USERS],
        ['group-a', 1, 0, 1]
      );
    } finally {
      resultDb.close();
    }

    assert.deepEqual(captureDailyUsage(dbPath, now), { logins: 0, activity: 0, management: 0, licenseGroups: 1 });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
