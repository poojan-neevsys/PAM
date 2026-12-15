import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { backupPathFrom, meetsRecoveryObjectives } = require('../dist/databaseBackup.js');

test('recovery objectives accept the exact RPO and RTO limits', () => {
  assert.equal(meetsRecoveryObjectives(24 * 60 * 60 * 1000, 8 * 60 * 60 * 1000), true);
});

test('recovery objectives reject data loss or recovery time beyond the limits', () => {
  assert.equal(meetsRecoveryObjectives(24 * 60 * 60 * 1000 + 1, 1), false);
  assert.equal(meetsRecoveryObjectives(1, 8 * 60 * 60 * 1000 + 1), false);
});

test('backup path uses a nonblank configured path or defaults beside the database', () => {
  assert.equal(backupPathFrom('/data/pam.db', { PAM_BACKUP_PATH: ' /backups/pam ' }), '/backups/pam');
  assert.equal(backupPathFrom('/data/pam.db', { PAM_BACKUP_PATH: '  ' }), '/data/pam.db.backup');
  assert.equal(backupPathFrom('/data/pam.db', {}), '/data/pam.db.backup');
});
