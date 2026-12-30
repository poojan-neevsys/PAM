import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContactsByGrant } from '../dist/ContactsByGrant.js';
import { AddGrantNotesDialog, PamNotesSection } from '../dist/contactsByGrant/sections.js';
import { EventStore } from '../dist/stores/events.js';

const render = (component) => renderToStaticMarkup(component);

function attribute(attrs, name) {
  const match = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs);
  return match?.[1]?.replaceAll('&amp;', '&').replaceAll('&quot;', '"') ?? null;
}

test('AC1: recipient tab shows recipient notes and not grant notes', () => {
  const grantNote = { id: 1, tag: 'Grant', text: 'grant-only', createdBy: 'staff', createdAt: '2026-01-01' };
  const recipientNote = { id: 2, tag: 'Recipient', text: 'recipient-only', createdBy: 'staff', createdAt: '2026-01-02' };
  const recipientHtml = render(React.createElement(PamNotesSection, {
    grantId: 10,
    notes: [grantNote],
    showRecipient: true,
    recipientNotes: [recipientNote],
  }));
  assert.match(recipientHtml, /recipient-only/);
  assert.doesNotMatch(recipientHtml, /grant-only/);

  const grantHtml = render(React.createElement(PamNotesSection, {
    grantId: 10,
    notes: [grantNote],
    recipientNotes: [recipientNote],
  }));
  assert.match(grantHtml, /grant-only/);
  assert.doesNotMatch(grantHtml, /recipient-only/);
});

test('AC2: the selected-grants note button is disabled when no row is selected', () => {
  const html = render(React.createElement(ContactsByGrant, {
    grants: [],
    filters: {},
    options: {},
  }));
  const button = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)]
    .find(([, , contents]) => /Add PAM Note to Selected Grants/i.test(contents));
  assert.ok(button, 'the bulk-note action is rendered');
  assert.match(button[1], /(?:^|\s)disabled(?:="")?(?:\s|$)/);
});

test('AC3: one bulk note is inserted for each of three selected grants', () => {
  const inserted = [];
  const transactions = [];
  const store = Object.create(EventStore.prototype);
  store.db = {
    exec(sql) { transactions.push(sql); },
    prepare(sql) {
      return { run(...values) { inserted.push({ sql, values }); } };
    },
  };
  store.recordEvent = () => {};

  const count = store.addPamNoteToGrants('staff@example.gov', [11, 22, 33], 'Shared note', 'FYI');
  assert.equal(count, 3);
  assert.deepEqual(inserted.map(({ values }) => values.slice(0, 3)), [
    [11, 'Shared note', 'FYI'],
    [22, 'Shared note', 'FYI'],
    [33, 'Shared note', 'FYI'],
  ]);
  assert.deepEqual(transactions, ['BEGIN', 'COMMIT']);
});

test('AC4: the bulk-note dialog carries the Grants search, filters, and page return URL', () => {
  const returnTo = '/grants?q=needle&status=Open&page=3&size=20';
  const html = render(React.createElement(AddGrantNotesDialog, {
    grants: [{ id: 11, fain: 'FAIN-11' }],
    note: '',
    tag: '',
    returnTo,
  }));
  const input = [...html.matchAll(/<input\b([^>]*)>/g)]
    .find(([, attrs]) => attribute(attrs, 'name') === 'returnTo');
  assert.ok(input, 'the dialog includes its return URL');
  assert.equal(attribute(input[1], 'value'), returnTo);
});
