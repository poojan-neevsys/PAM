import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RecipientContactsSection } from '../dist/RecipientDetail.js';
import { isContactEditEnabled } from '../dist/featureFlags.js';

const contacts = {
  recipientContacts: [{
    name: 'Recipient Contact',
    phone: '555-0100',
    email: 'recipient@example.gov',
    jobTitle: 'Director',
    source: 'PAM',
    roles: ['AO'],
    activeGrants: 2,
  }],
  grantorContacts: [{
    name: 'Grantor Contact',
    phone: '555-0101',
    email: 'grantor@example.gov',
    jobTitle: '',
    source: 'External',
    roles: ['GMS'],
    activeGrants: 1,
  }],
};

function renderContacts() {
  return renderToStaticMarkup(createElement(RecipientContactsSection, { contacts }));
}

function headersFor(markup, caption) {
  const tables = markup.match(/<table\b[\s\S]*?<\/table>/g) ?? [];
  const table = tables.find((candidate) => candidate.includes(`<caption>${caption}</caption>`));
  assert.ok(table, `expected a table captioned ${caption}`);
  const header = table.match(/<thead\b[\s\S]*?<\/thead>/)?.[0];
  assert.ok(header, `expected table headers for ${caption}`);
  return [...header.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map(([, text]) => text.replace(/<[^>]*>/g, '').trim());
}

test('Recipient Contacts shows the required columns in order', () => {
  const markup = renderContacts();
  assert.deepEqual(headersFor(markup, 'Recipient Contacts'), [
    'Name', 'Phone', 'Email', 'Job Title', 'Active Grants', 'Source',
  ]);
});

test('Grantor Contacts shows the required columns in order', () => {
  const markup = renderContacts();
  assert.deepEqual(headersFor(markup, 'Grantor Contacts'), [
    'Name', 'Phone', 'Email', 'Role', 'Active Grants',
  ]);
});

test('Add Recipient Contact button visibility follows the contact-edit feature flag', () => {
  const markup = renderContacts();
  const hasButton = /<button\b[^>]*>\s*Add Recipient Contact\s*<\/button>/.test(markup);
  assert.equal(hasButton, isContactEditEnabled());
});
