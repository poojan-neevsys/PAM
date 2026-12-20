import { createRequire } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { SendEmail, convertEmailTemplateToEmailText } = require('../dist/SendEmail.js');
const { SF425_OVERDUE_TEMPLATE } = require('../dist/seed.js');

test('SF-425 template fills its FAIN and overdue report columns without template tokens', () => {
  const context = {
    fain: 'FAIN-123',
    ffrItems: [
      { awardNumber: 'AWARD-1', reportingPeriod: '2026-06-30', reportingFrequency: 'Quarterly', dueDate: '2026-07-30' },
      { awardNumber: 'AWARD-2', reportingPeriod: '2026-09-30', reportingFrequency: 'Annual', dueDate: '2026-10-30' },
    ],
  };
  const subject = convertEmailTemplateToEmailText(SF425_OVERDUE_TEMPLATE.subject, context);
  const body = convertEmailTemplateToEmailText(SF425_OVERDUE_TEMPLATE.body, context);

  assert.match(subject, /FAIN-123/);
  assert.doesNotMatch(subject, /###\w+###/);
  assert.match(body, /Award Number \| Reporting Period \| Reporting Frequency \| Report Due Date/);
  assert.match(body, /AWARD-1 \| 2026-06-30 \| Quarterly \| 2026-07-30/);
  assert.match(body, /AWARD-2 \| 2026-09-30 \| Annual \| 2026-10-30/);
  assert.doesNotMatch(body, /###\w+###/);
});

test('Custom Blank is an editable form state with empty Subject and Message', () => {
  const props = {
    sender: { name: 'Demo Sender', email: 'sender@example.org' },
    recordQuery: { key: 'grant', value: '1' },
    recordLabel: 'Demo Grant',
    recipientContacts: [{ name: 'Demo Recipient', email: 'recipient@example.org', role: 'Recipient' }],
    grantorContacts: [],
    templates: [],
    template: 'custom',
    to: '',
    cc: '',
    subject: '',
    body: '',
    bcc: '',
    testMode: false,
  };
  const markup = renderToStaticMarkup(React.createElement(SendEmail, props));

  assert.match(markup, /<option value="custom"[^>]*>Custom Blank<\/option>/);
  assert.match(markup, /id="email-subject"[^>]*value=""/);
  assert.match(markup, /id="email-body-editor"[^>]*contenteditable="true"/);
  assert.doesNotMatch(markup, /id="email-body-editor"[^>]*>[^<]+/);
});
