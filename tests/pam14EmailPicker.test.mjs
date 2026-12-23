import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SendEmail } from '../dist/SendEmail.js';

function render(overrides = {}) {
  const props = {
    sender: { name: 'Signed In User', email: 'user@example.test' },
    recordQuery: { key: 'grant', value: '1' },
    recordLabel: 'FAIN-1',
    recipientName: 'Example Recipient',
    recipientContacts: [
      { name: 'Zulu Contact', email: 'zulu@example.test', role: '' },
      { name: 'Alpha Contact', email: 'alpha@example.test', role: 'Recipient' },
    ],
    grantorContacts: [
      { name: 'Signed In User', email: 'user@example.test', role: 'Grantor' },
      { name: 'Other Grantor', email: 'other@example.test', role: 'Grantor Staff' },
    ],
    templates: [],
    template: 'custom',
    to: 'alpha@example.test',
    cc: 'user@example.test',
    subject: 'Subject',
    body: 'Signed In User\nuser@example.test',
    bcc: '',
    testMode: false,
    bodyHtml: '<p><strong>Signed In User</strong><br><strong>user@example.test</strong></p>',
    ...overrides,
  };
  return renderToStaticMarkup(createElement(SendEmail, props));
}

test('contact picker links render titled dialogs with grid, sorted linked names, roles, and counts', () => {
  const html = render();
  assert.match(html, /Select Recipient Contacts \(On Grant\)/);
  assert.match(html, /Select Grantor Contacts \(On Grant\)/);
  assert.match(html, /Recipient Contacts for Example Recipient/);
  assert.match(html, /Grantor Contacts for Example Recipient/);
  assert.match(html, /aria-haspopup="dialog"/);
  assert.match(html, /data-select-all/);
  assert.match(html, /aria-sort="ascending"/);
  assert.ok(html.indexOf('Alpha Contact') < html.indexOf('Zulu Contact'));
  assert.match(html, /text-decoration:underline dotted/);
  assert.match(html, /Alpha Contact/);
  assert.match(html, />–</);
  assert.match(html, /1 selected/);
  assert.match(html, /2 items/);
});

test('grantor picker includes all supplied grantor staff and locks the selected signed-in user', () => {
  const html = render();
  assert.match(html, /Other Grantor/);
  assert.match(html, /Signed In User/);
  const boxes = html.match(/<input\b[^>]*data-row[^>]*>/g) ?? [];
  const own = boxes.find((box) => box.includes('value="user@example.test"'));
  const other = boxes.find((box) => box.includes('value="other@example.test"'));
  assert.ok(own && other);
  assert.match(own, /\bchecked=""/);
  assert.match(own, /\bdisabled=""/);
  assert.doesNotMatch(other, /\b(checked|disabled)=""/);
});

test('message toolbar has grouped controls, icons, and the info icon', () => {
  const html = render();
  assert.match(html, /role="group" aria-label="Text formatting"/);
  assert.match(html, /role="group" aria-label="Link"/);
  assert.match(html, /role="group" aria-label="Lists"/);
  assert.match(html, /role="group" aria-label="Table"/);
  assert.match(html, /aria-label="Insert link"[^>]*>[\s\S]*?<svg/);
  assert.match(html, /aria-label="Insert table"[^>]*>[\s\S]*?<svg/);
  assert.match(html, /aria-label="Message help"/);
});

test('Custom Blank signature is bold and rendered inside the editable message', () => {
  const html = render();
  const editor = html.match(/<span[^>]*id="email-body-editor"[^>]*>([\s\S]*?)<\/span>/);
  assert.ok(editor);
  assert.match(editor[1], /<strong>Signed In User<\/strong>/);
  assert.match(editor[1], /<strong>user@example\.test<\/strong>/);
});
