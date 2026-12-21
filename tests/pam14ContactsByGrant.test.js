import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContactsByGrant } from '../dist/contactsByGrant/page.js';
import { contactRoutes } from '../dist/routes/contacts.js';

test('By Grant renders its list card title', () => {
  const html = renderToStaticMarkup(createElement(ContactsByGrant, { contactsView: true }));
  assert.match(html, /class="card"/);
  assert.match(html, /Contacts List By Grants/);
});

test('By Grant renders a contact validation error as an alert', () => {
  const html = renderToStaticMarkup(
    createElement(ContactsByGrant, { contactsView: true, contactError: 'Enter a valid contact name.' })
  );
  assert.match(html, /role="alert"/);
  assert.match(html, /valid contact name/);
});

test('the root Contacts route redirects instead of rendering the legacy page', async () => {
  let response;
  await contactRoutes({
    req: { method: 'GET' },
    res: {},
    url: new URL('http://localhost/'),
    send: (...args) => { response = args; return args; },
    store: {},
    upstream: undefined
  });
  assert.equal(response[0], 303);
  assert.equal(response[2].Location, '/contacts-by-grant');
});
