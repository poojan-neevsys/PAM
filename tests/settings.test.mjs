import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SETTINGS, saveSettings } from '../dist/settings.js';

test('saveSettings stores submitted settings and audits changed values', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pam-settings-'));
  const dbPath = join(dir, 'settings.db');
  const env = {
    PAM_FEATURE_CONTACTEDIT: 'false',
    PAM_FEATURE_ASSIGNMENTEDIT: 'false',
    PAM_FEATURE_UPSTREAMWRITEBACK: 'false',
    PAM_FEATURE_USAGECAPTURE: 'false',
    PAM_SUPPORT_MAILBOX: 'help@example.org',
    PAM_EMAIL_BCC: '',
    PAM_EMAIL_ADMINS: '',
    PAM_EXPORT_MAX_ROWS: '100',
  };
  const submitted = {
    'pam.feature.contactEdit': 'true',
    'pam.feature.assignmentEdit': 'false',
    'pam.feature.upstreamWriteback': 'false',
    'pam.feature.usageCapture': 'false',
    'pam.support.mailbox': 'help@example.org',
    'pam.email.bcc': '',
    'pam.email.testAdmins': '',
    'pam.export.maxRows': '100',
  };

  try {
    const errors = saveSettings(dbPath, submitted, 'admin@example.org', new Date('2026-01-02T03:04:05.000Z'), env);
    assert.deepEqual(errors, {});
    assert.equal(env.PAM_FEATURE_CONTACTEDIT, 'true');

    const db = new DatabaseSync(dbPath);
    try {
      const settings = db.prepare('SELECT setting_key, setting_value FROM PAM_SETTING ORDER BY setting_key').all()
        .map((row) => ({ key: String(row.setting_key), value: String(row.setting_value) }));
      assert.equal(settings.length, SETTINGS.length);
      assert.equal(settings.find((row) => row.key === 'pam.feature.contactEdit')?.value, 'true');

      const audit = db.prepare('SELECT setting_key, old_value, new_value, changed_by, changed_at FROM PAM_SETTING_AUDIT').all()
        .map((row) => ({
          key: String(row.setting_key),
          oldValue: String(row.old_value),
          newValue: String(row.new_value),
          changedBy: String(row.changed_by),
          changedAt: String(row.changed_at),
        }));
      assert.deepEqual(audit, [{
        key: 'pam.feature.contactEdit',
        oldValue: 'false',
        newValue: 'true',
        changedBy: 'admin@example.org',
        changedAt: '2026-01-02T03:04:05.000Z',
      }]);
    } finally {
      db.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
