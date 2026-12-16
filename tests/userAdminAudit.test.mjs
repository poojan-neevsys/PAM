import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { ensureUserAdminSchema, setUserStatus } from '../dist/userAdmin.js';
import { NO_LICENSE_GROUP } from '../dist/userMetrics.js';

const directory = mkdtempSync(join(tmpdir(), 'pam-user-admin-audit-'));
after(() => rmSync(directory, { recursive: true, force: true }));

test('status change for a user with no group rows is written to the management log', () => {
  const dbPath = join(directory, 'pam.db');
  const db = new DatabaseSync(dbPath);
  try {
    ensureUserAdminSchema(db);
    db.prepare(`INSERT INTO PAM_APP_USER
      (user_email, first_name, last_name, user_type, status, sign_in_method, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run('person@example.gov', 'Test', 'User', 'basic', 'active', 'piv', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
  } finally {
    db.close();
  }

  setUserStatus(dbPath, 'person@example.gov', 'inactive', new Date('2026-02-01T00:00:00.000Z'));

  const verify = new DatabaseSync(dbPath);
  try {
    const rows = verify.prepare(`SELECT license_group, status FROM pam_user_management_event
      WHERE user_email = ? ORDER BY occurred_at`).all('person@example.gov');
    const plainRows = rows.map((row) => ({ licenseGroup: String(row.license_group), status: String(row.status) }));
    // AB#ST-026, criterion 2: logged against the no-group marker (NO_LICENSE_GROUP, whose stored value is "(none)").
    assert.equal(NO_LICENSE_GROUP, '(none)');
    assert.deepEqual(plainRows, [{ licenseGroup: NO_LICENSE_GROUP, status: 'inactive' }]);
  } finally {
    verify.close();
  }
});
