import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContactsByContact } from '../dist/ContactsByContact.js';
import { AssignmentsPanel } from '../dist/contactsByGrant/panels.js';

test('By Contact presents its two summary cards side by side with non-wrapping labels', () => {
  const html = renderToStaticMarkup(React.createElement(ContactsByContact, {
    result: {
      rows: [],
      stats: { totalGrantorContacts: 1, totalRecipientContacts: 2, averageContactsPerRecipient: 3 },
      sourceBreakdown: [{ source: 'Example System', count: 1 }],
    },
  }));

  assert.match(html, /aria-label="Contact Stats"[^>]*style="[^"]*flex:0 0 50%/);
  assert.match(html, /aria-labelledby="contact-stats-heading"[^>]*style="[^"]*flex:1 1 0/);
  assert.match(html, /aria-labelledby="source-breakdown-heading"[^>]*style="[^"]*flex:1 1 0/);
  assert.match(html, /Total Grantor Contacts/);
  assert.match(html, /white-space:nowrap/);
});

test('Assignments panel renders one item count and a close control', () => {
  const html = renderToStaticMarkup(React.createElement(AssignmentsPanel, {
    selected: { id: 1, gsModule: 'MGM' },
    assignments: [{ name: 'Example Contact', phone: '', email: 'example@example.test', role: 'GMS', startDate: '', endDate: '' }],
    selectedUpdatedAt: '',
    closeHref: '/contacts-by-grant',
    showActions: false,
  }));

  assert.match(html, /aria-label="Close"/);
  assert.equal((html.match(/\bitems\b/g) ?? []).length, 1);
  assert.match(html, /<strong>1<\/strong> items/);
});
