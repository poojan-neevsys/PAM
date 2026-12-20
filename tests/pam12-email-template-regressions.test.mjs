import { createRequire } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { SendEmail, convertEmailTemplateToEmailText, fillPlaceholders } = require('../dist/SendEmail.js');

test('template conversion fills known values and removes unresolved placeholder tokens', () => {
  assert.equal(
    convertEmailTemplateToEmailText('Grant ###FAIN### ###Unknown###', { fain: 'FAIN-1' }),
    'Grant FAIN-1 '
  );
  assert.equal(fillPlaceholders('Hello {{ Recipient }} {{Unknown}}', { Recipient: 'Ada' }), 'Hello Ada ');
});

test('Custom Blank is selected with empty editable Subject and Message fields', () => {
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
  assert.match(markup, /id="email-body" name="body" value=""/);
});
