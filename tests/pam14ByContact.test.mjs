import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BY_CONTACT_PAGE_SIZE, ContactsByContact } from '../dist/ContactsByContact.js';
import { gridPaging } from '../dist/Pager.js';
import { ContactDataStore } from '../dist/stores/contacts.js';

const stats = {
  totalGrantorContacts: 1315,
  totalRecipientContacts: 57167,
  averageContactsPerRecipient: 2,
};

function contact(overrides = {}) {
  return {
    name: 'Alex Contact',
    phone: '555-0100',
    email: 'alex@example.gov',
    jobTitle: 'CHIEF EXECUTIVE OFFICER',
    contactType: 'Recipient',
    organization: 'Example Recipient',
    source: 'PAM',
    status: 'Active',
    statusColor: '#507847',
    ...overrides,
  };
}

function render(props = {}) {
  return renderToStaticMarkup(createElement(ContactsByContact, {
    result: { rows: [contact()], stats, sourceBreakdown: [] },
    ...props,
  }));
}

test('AC1: By Contact toolbar omits Export', () => {
  const html = render();
  assert.doesNotMatch(html, /Export contacts|>Export</i);
});

test('AC2: Name links to Contact Detail and defaults to ascending', () => {
  const html = render();
  assert.match(html, /<th[^>]*>Name\s*<span[^>]*>↑<\/span><\/th>/);
  assert.match(html, /href="\/contact-detail\?name=Alex%20Contact&amp;email=alex%40example\.gov&amp;scope=active"[^>]*>Alex Contact<\/a>/);
});

test('AC3: Email is a dotted-underlined mail link', () => {
  const html = render();
  assert.match(html, /href="mailto:alex%40example\.gov"[^>]*style="text-decoration:underline dotted"/);
});

test('AC4: contact job title is uppercased from the stored job_title value', () => {
  const db = {
    prepare() {
      return {
        all() {
          return [{
            name: 'Alex Contact', phone: '', email: 'alex@example.gov', role: 'AO', storedJobTitle: ' chief executive officer ',
            source: 'PAM', endDate: '', startDate: '2020-01-01', recipient: 'Example Recipient', programOffice: 'Office',
            portfolio: '', region: '', grantProgram: '', grantStatus: 'Active',
          }];
        },
      };
    },
  };
  const store = Object.create(ContactDataStore.prototype);
  store.db = db;
  const result = store.listContacts({}, 'all', '2024-01-01');
  assert.equal(result.rows[0].jobTitle, 'CHIEF EXECUTIVE OFFICER');
});

test('AC5, AC6, AC7: By Contact pager has the Appian range, disabled first controls, and no size or items count', () => {
  assert.equal(BY_CONTACT_PAGE_SIZE, 25);
  const rows = Array.from({ length: 19172 }, () => contact());
  const paging = gridPaging(new URLSearchParams(), '/contacts-by-contact', rows.length, BY_CONTACT_PAGE_SIZE);
  const html = render({ result: { rows, stats, sourceBreakdown: [] }, paging });
  assert.match(html, /<strong>1 – 25<\/strong> of 19,172/);
  assert.match(html, /aria-disabled="true" style="color:#A6A6A6;cursor:default"/);
  // Only the shown text counts: the page's CSS also holds the word "items".
  const text = html.replace(/<(style|script)\b[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ');
  assert.match(text, /of 19,172/);
  assert.doesNotMatch(text, /Rows per page|\bitems\b/);
});

test('AC8: Contact Stats formats the two totals and retains the average tile below', () => {
  const html = render();
  assert.match(html, /Total Grantor Contacts/);
  assert.match(html, /Total Recipient Contacts/);
  assert.match(html, />1,315</);
  assert.match(html, />57,167</);
  assert.match(html, /Average Contacts per Recipient/);
});

test('AC9, AC10: donut uses the requested ordered palette and has a round-dot legend with segment hover labels', () => {
  const colors = ['#507847', '#82C272', '#00A88F', '#0087AC', '#005FAA', '#26448C', '#323B81'];
  const sourceBreakdown = colors.map((_, i) => ({ source: `Source${i + 1}`, count: i + 1 }));
  sourceBreakdown[0] = { source: 'MGMEligibleOrganizations', count: 17363 };
  const html = render({ result: { rows: [contact()], stats, sourceBreakdown } });
  assert.match(html, /<svg[^>]*width="140"[^>]*height="140"/);
  const strokes = [...html.matchAll(/<circle[^>]*stroke="(#[0-9A-Fa-f]{6})"/g)].map((match) => match[1]);
  assert.deepEqual(strokes, colors);
  assert.match(html, /<title>MGMEligibleOrganizations 17363<\/title>/);
  assert.match(html, /MGMEligibleOrganizations \(17,363\)/);
  assert.match(html, /border-radius:50%;background:#507847/);
  assert.match(html, /<ul[^>]*>.*<\/ul>/);
});
