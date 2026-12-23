import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SendEmail, SEND_EMAIL_SCRIPT } from '../dist/SendEmail.js';
import { grantDetailHref } from '../dist/RecordLinks.js';

function props(overrides = {}) {
  return {
    sender: { name: 'Sender', email: 'sender@example.org' },
    recordQuery: { key: 'grant', value: '17' },
    recordLabel: 'Grant 17',
    recipientContacts: [{ name: 'Recipient', email: 'recipient@example.org', role: 'AO' }],
    grantorContacts: [{ name: 'Grantor', email: 'grantor@example.org', role: 'GMS' }],
    templates: [{ id: 12, name: 'Grant FFR SF-425 Submission Overdue', subject: 'Filled subject', body: 'Filled message' }],
    template: '',
    to: 'recipient@example.org',
    cc: 'sender@example.org',
    subject: '',
    body: '',
    bcc: '',
    testMode: false,
    ...overrides,
  };
}

function render(overrides = {}) {
  return renderToStaticMarkup(createElement(SendEmail, props(overrides)));
}

test('Send Email renders the shared modal title and close control', () => {
  const html = render();
  assert.match(html, /Send Email/);
  assert.match(html, /×/);
});

test('Cancel and modal close target the grant detail', () => {
  const html = render();
  const links = [...html.matchAll(/<a\b([^>]*)>(?:<span[^>]*>)?([^<]*)(?:<\/span>)?<\/a>/g)].filter(([, , text]) => text === 'CANCEL' || text === '×');
  assert.deepEqual(links.map(([, , text]) => text).sort(), ['CANCEL', '×']);
  for (const [, attributes] of links) assert.ok(attributes.includes(`href="${grantDetailHref(17)}"`));
});

test('template selector starts with the italic placeholder, then Custom Blank and alert templates', () => {
  const html = render();
  assert.match(html, /<option value=""[^>]*selected[^>]*>--- Select a Template ---<\/option>/);
  assert.ok(html.indexOf('Custom Blank') < html.indexOf('Grant FFR SF-425 Submission Overdue'));
});

test('template changes submit immediately and the form has no Apply button', () => {
  const html = render();
  assert.doesNotMatch(html, /Apply template/);
  assert.match(SEND_EMAIL_SCRIPT, /addEventListener\('change',[\s\S]*?f\.submit\(\)/);
});

test('a selected template displays its filled subject and message', () => {
  const html = render({ template: '12', subject: 'Filled subject', body: 'Filled message' });
  assert.match(html, /id="email-subject"/);
  assert.match(html, /Filled subject/);
  assert.match(html, /Filled message/);
});

test('before a template, Subject and contact links are hidden and Message is disabled with the hint', () => {
  const html = render();
  assert.doesNotMatch(html, /id="email-subject"/);
  assert.match(html, /id="email-body-disabled"[^>]*aria-disabled="true"/);
  assert.match(html, /<em>Select a template to create and edit your message\.<\/em>/);
  assert.doesNotMatch(html, /Select Recipient Contacts \(On Grant\)/);
  assert.doesNotMatch(html, /Select Grantor Contacts \(On Grant\)/);
});

test('contact links appear after a template is selected', () => {
  const html = render({ template: '12', subject: 'Filled subject', body: 'Filled message' });
  assert.match(html, /Select Recipient Contacts \(On Grant\)/);
  assert.match(html, /Select Grantor Contacts \(On Grant\)/);
});
