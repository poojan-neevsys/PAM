import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { emailTemplatesPage } = require('../dist/emailTemplateAdmin.js');

test('email template page displays template text and its selected on/off state', () => {
  const page = emailTemplatesPage([
    {
      id: 3,
      name: 'Reminder',
      alertType: 'Due Soon',
      subject: 'Notice',
      body: '<p>Please respond</p>',
      active: false,
    },
  ]);

  assert.match(page, /Reminder/);
  assert.match(page, /Due Soon/);
  assert.match(page, /Notice/);
  assert.match(page, /&lt;p&gt;Please respond&lt;\/p&gt;/);
  assert.match(page, /<td>Off<\/td>/);
  assert.match(page, /<option value="false" selected>Off<\/option>/);
});
