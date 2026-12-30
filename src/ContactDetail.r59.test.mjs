import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContactDetail, arrangeContactDetail } from '../dist/ContactDetail.js';
import { assignmentRoleLabel } from '../dist/contactsByGrant/filters.js';

function makeDetail(overrides = {}) {
  return {
    name: 'Jane Doe',
    email: 'jane@example.gov',
    phone: '555-0100',
    jobTitle: 'Director',
    comment: '',
    recipients: ['Example Recipient'],
    departments: ['Operations'],
    sources: ['PAM'],
    lastUpdated: '2026-01-02T12:00:00Z',
    assignments: [],
    grantAssociations: [],
    ...overrides,
  };
}

function markup(detail) {
  return renderToStaticMarkup(createElement(ContactDetail, { detail }));
}

test('contact heading uses name and email, and uses the name alone without email', () => {
  const withEmail = markup(makeDetail());
  assert.match(withEmail, /<h1[^>]*>Jane Doe \| jane@example\.gov<\/h1>/);

  const withoutEmail = markup(makeDetail({ email: '' }));
  assert.match(withoutEmail, /<h1[^>]*>Jane Doe<\/h1>/);
});

test('summary renders the six fields before Last Updated in a four-column grid', () => {
  const html = markup(makeDetail());
  const labels = ['Job Title', 'Recipients', 'Department', 'Source', 'Email', 'Phone', 'Last Updated'];
  let previous = -1;
  for (const label of labels) {
    const index = html.indexOf(`<dt`, previous + 1);
    assert.notEqual(index, -1, `missing summary label ${label}`);
    const end = html.indexOf('</dt>', index);
    assert.notEqual(end, -1);
    assert.ok(html.slice(index, end).includes(label), `expected ${label} in summary order`);
    previous = end;
  }
  assert.match(html, /grid-template-columns:repeat\(4, ?minmax\(0, ?1fr\)\)/);
});

test('both lists render ACTIVE and ALL tabs, search controls, and their requested columns', () => {
  const html = markup(makeDetail());
  assert.equal((html.match(/>ACTIVE<\/a>/g) ?? []).length, 2);
  assert.equal((html.match(/>ALL<\/a>/g) ?? []).length, 2);
  assert.match(html, /id="assign-search"/);
  assert.match(html, /id="assoc-search"/);
  for (const heading of ['Role', 'FAIN', 'Project Period', 'PMS Status', 'Assignment Start Date', 'Assignment End Date', 'Assignment Status', 'Source']) {
    assert.ok(html.includes(heading), `missing list column ${heading}`);
  }
  const rows = [
    { role: 'PI/PD', fain: 'F-1', projectPeriod: '2025', pmsStatus: 'OPEN', source: 'Linked Data' },
    { role: 'AO', fain: 'F-2', projectPeriod: '2025', pmsStatus: 'OPEN', source: 'Other' },
  ];
  const arranged = arrangeContactDetail(makeDetail({ grantAssociations: rows }), 'Linked Data');
  assert.deepEqual(arranged.grantAssociations.map((row) => row.source), ['Linked Data']);

  const sorted = arrangeContactDetail(makeDetail({ grantAssociations: rows }), '').grantAssociations;
  assert.deepEqual(sorted.map((row) => assignmentRoleLabel(row.role)),
    [...sorted.map((row) => assignmentRoleLabel(row.role))].sort((a, b) => a.localeCompare(b)));
});

test('comment card is absent for a blank comment and present for a nonblank comment', () => {
  assert.doesNotMatch(markup(makeDetail({ comment: '  \n ' })), /<h2[^>]*>Comment<\/h2>/);
  assert.match(markup(makeDetail({ comment: 'A note' })), /<h2[^>]*>Comment<\/h2>/);
});
