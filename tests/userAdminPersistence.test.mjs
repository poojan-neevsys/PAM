import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createUser, readAdminUsers, savedAccessFor, setUserGroups, setUserStatus } from '../dist/userAdmin.js';

test('creates a PIV-only user, persists group and status changes, and records membership changes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pam-user-admin-'));
  const dbPath = join(dir, 'pam.db');
  const now = new Date('2026-01-02T03:04:05.000Z');
  try {
    assert.equal(
      createUser(dbPath, { email: 'JANE.DOE@example.com', firstName: 'jANE', lastName: 'doe', userType: 'basic' }, now),
      'jane.doe@example.com'
    );

    let db = new DatabaseSync(dbPath);
    try {
      const user = db.prepare('SELECT user_email, user_type, status, sign_in_method FROM PAM_APP_USER').get();
      assert.deepEqual(
        { email: user.user_email, type: user.user_type, status: user.status, signIn: user.sign_in_method },
        { email: 'jane.doe@example.com', type: 'basic', status: 'active', signIn: 'piv' }
      );
      const columns = db.prepare('PRAGMA table_info(PAM_APP_USER)').all().map((c) => c.name);
      assert.equal(columns.includes('password'), false);
    } finally {
      db.close();
    }

    setUserGroups(
      dbPath,
      'jane.doe@example.com',
      { role: 'ROLE_GMS', portfolio: 'Portfolio A', features: ['FEATURE_MPA'] },
      now
    );
    assert.deepEqual(savedAccessFor(dbPath, 'jane.doe@example.com'), {
      active: true,
      groups: ['ALL_USERS', 'FEATURE_MPA', 'Portfolio A', 'ROLE_GMS'],
    });

    setUserStatus(dbPath, 'jane.doe@example.com', 'inactive', now);
    assert.equal(savedAccessFor(dbPath, 'jane.doe@example.com').active, false);
    setUserStatus(dbPath, 'jane.doe@example.com', 'active', now);
    assert.equal(savedAccessFor(dbPath, 'jane.doe@example.com').active, true);

    const users = readAdminUsers(dbPath).map((u) => ({
      username: u.username,
      firstName: u.firstName,
      lastName: u.lastName,
      roleGroup: u.roleGroup,
      portfolioGroups: u.portfolioGroups,
      featureGroups: u.featureGroups,
    }));
    assert.deepEqual(users, [{
      username: 'jane.doe@example.com',
      firstName: 'Jane',
      lastName: 'Doe',
      roleGroup: 'ROLE_GMS',
      portfolioGroups: ['Portfolio A'],
      featureGroups: ['FEATURE_MPA'],
    }]);

    db = new DatabaseSync(dbPath);
    try {
      const events = db.prepare('SELECT change_type, status FROM pam_user_management_event ORDER BY id').all()
        .map((e) => ({ type: e.change_type, status: e.status }));
      assert.equal(events.some((e) => e.type === 'added' && e.status === 'active'), true);
      assert.equal(events.some((e) => e.type === 'status_changed' && e.status === 'inactive'), true);
      assert.equal(events.some((e) => e.type === 'status_changed' && e.status === 'active'), true);
    } finally {
      db.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});