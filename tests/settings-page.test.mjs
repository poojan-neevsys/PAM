import test from 'node:test';
import assert from 'node:assert/strict';
import { SETTINGS, settingsPage } from '../dist/settings.js';

test('settings page renders each configured setting with a matching label and field', () => {
  const page = settingsPage({}, {
    PAM_FEATURE_CONTACTEDIT: 'false',
    PAM_FEATURE_ASSIGNMENTEDIT: 'false',
    PAM_FEATURE_UPSTREAMWRITEBACK: 'false',
    PAM_FEATURE_USAGECAPTURE: 'false',
    PAM_SUPPORT_MAILBOX: 'help@example.org',
    PAM_EMAIL_BCC: '',
    PAM_EMAIL_ADMINS: '',
    PAM_EXPORT_MAX_ROWS: '100',
  });

  assert.match(page, /<h1>Settings<\/h1>/);
  assert.match(page, /action="\/admin\/settings"/);
  for (const def of SETTINGS) {
    assert.ok(page.includes(`<label for="setting-${SETTINGS.indexOf(def)}">${def.label}</label>`));
    assert.ok(page.includes(`name="${def.key}"`));
  }
});

test('settings page escapes submitted values and associates validation errors with their fields', () => {
  const key = 'pam.support.mailbox';
  const page = settingsPage({
    values: { [key]: 'bad\"><script>alert(1)</script>' },
    errors: { [key]: '<invalid>' },
  }, {});

  assert.ok(page.includes('value="bad&amp;quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;') === false);
  assert.ok(page.includes('value="bad&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(page.includes('aria-describedby="setting-4-error"'));
  assert.ok(page.includes('&lt;invalid&gt;'));
  assert.ok(page.includes('autofocus'));
});
