import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { ContactsByGrant, ContactsViewTabs } = require('../dist/ContactsByGrant.js');
const { ContactsByRecipient } = require('../dist/ContactsByRecipient.js');
const { ContactsByContact } = require('../dist/ContactsByContact.js');
const { ContactsPage } = require('../dist/ContactsPage.js');

const render = (component, props = {}) => renderToStaticMarkup(createElement(component, props));

test('Contacts view tabs link to all three views', () => {
  const markup = render(ContactsViewTabs, { current: 'grant' });
  assert.match(markup, /<a[^>]*href="\/contacts-by-grant"[^>]*>By Grant<\/a>/);
  assert.match(markup, /<a[^>]*href="\/contacts-by-recipient"[^>]*>By Recipient<\/a>/);
  assert.match(markup, /<a[^>]*href="\/contacts-by-contact"[^>]*>By Contact<\/a>/);
});

test('each Contacts page renders the Contacts views navigation', () => {
  const pages = [
    ['ContactsByGrant', ContactsByGrant, { contactsView: true }],
    ['ContactsByRecipient', ContactsByRecipient, {}],
    ['ContactsByContact', ContactsByContact, {}],
    ['ContactsPage', ContactsPage, {}],
  ];
  // ST-021: a page may render the shared ContactsViewTabs instead of writing the nav out; either way the markup carries it.
  assert.match(render(ContactsViewTabs, { current: 'grant' }), /<nav[^>]*aria-label="Contacts views"/);
  for (const [name, component, props] of pages) {
    const markup = render(component, props);
    const nav = markup.match(/<nav[^>]*aria-label="Contacts views"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
    assert.ok(nav, name);
    assert.match(nav, /By Grant/, name);
    assert.match(nav, /By Recipient/, name);
    assert.match(nav, /By Contact/, name);
  }
});
