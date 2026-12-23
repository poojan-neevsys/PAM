import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BY_CONTACT_PAGE_SIZE, ContactsByContact } from '../dist/ContactsByContact.js';
import { gridPaging } from '../dist/Pager.js';
import { ContactStore } from '../dist/contactStore.js';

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
  assert.match(html, /<th[^>]*aria-sort="ascending"[^>]*><a[^>]*>Name\s*<span[^>]*>↑<\/span><\/a><\/th>/);
  assert.equal((html.match(/↑|↓/g) ?? []).length, 1);
  assert.match(html, /href="\/contact-detail\?name=Alex%20Contact&amp;email=alex%40example\.gov&amp;scope=active"[^>]*>Alex Contact<\/a>/);
});

test('AC3: Email is a dotted-underlined mail link', () => {
  const html = render();
  assert.match(html, /href="mailto:alex%40example\.gov"[^>]*style="text-decoration:underline dotted"/);
});

test('AC4: contact job title is uppercased from the stored job_title value', () => {
  const store = new ContactStore(':memory:');
  try {
    const grant = store.db.prepare("INSERT INTO grant_record (fain, status, recipient, program_office) VALUES ('F-1', 'O', 'Example Recipient', 'Office')").run();
    store.db
      .prepare("INSERT INTO grant_assignment (grant_id, role, name, phone, email, start_date, job_title, source) VALUES (?, 'AO', 'Alex Contact', '', 'alex@example.gov', '2020-01-01', ' chief executive officer ', 'PAM')")
      .run(Number(grant.lastInsertRowid));
    assert.equal(store.listContacts({}, 'all', '2024-01-01').rows[0].jobTitle, 'CHIEF EXECUTIVE OFFICER');
  } finally {
    store.db.close();
  }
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
