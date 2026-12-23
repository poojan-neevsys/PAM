import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AssignmentsPanel } from '../dist/contactsByGrant/panels.js';
import { ContactsByRecipient } from '../dist/ContactsByRecipient.js';

const assignment = {
  name: 'Alice Example',
  email: 'alice@example.com',
  phone: '555-0100',
  role: 'GS',
  startDate: '',
  endDate: '',
};

function anchorWithHref(html, hrefPattern) {
  return html.match(new RegExp(`<a\\b(?=[^>]*href="${hrefPattern}")[^>]*>[\\s\\S]*?<\\/a>`));
}

test('Assignments toolbar includes search, export, saved filters, and refresh controls', () => {
  const html = renderToStaticMarkup(React.createElement(AssignmentsPanel, {
    selected: { id: 7, gsModule: 'MGM' },
    assignments: [assignment],
    selectedUpdatedAt: '',
    closeHref: '/contacts-by-grant',
    panelHref: '/contacts-by-grant?grant_open=7',
  }));

  assert.match(html, /name="aq"/);
  assert.match(html, /SEARCH/);
  assert.ok(anchorWithHref(html, '\\/grants\\/7\\/export'), 'export control should link to the grant export');
  assert.ok(anchorWithHref(html, '\\/saved-filters'), 'saved-filters control should be present');
  assert.ok(anchorWithHref(html, '\\/contacts-by-grant\\?grant_open=7'), 'refresh control should return to the panel URL');
});

test('By Recipient assignment name and email render as styled links', () => {
  const html = renderToStaticMarkup(React.createElement(ContactsByRecipient, {
    selected: 'Recipient Example',
    path: '/contacts-by-recipient',
    assignmentsByFain: [{ fain: 'FAIN-1', assignments: [assignment] }],
  }));

  const nameLink = anchorWithHref(html, '\\/contact-detail\\?name=Alice%20Example&amp;email=alice%40example\\.com&amp;type=grantor');
  assert.ok(nameLink, 'assignment name should link to Contact Detail');
  assert.match(nameLink[0], /color:#336A90/);

  const emailLink = anchorWithHref(html, 'mailto:alice%40example\\.com');
  assert.ok(emailLink, 'assignment email should use a mailto link');
  assert.match(emailLink[0], /color:#336A90/);
  assert.match(emailLink[0], /text-decoration:underline dotted/);
});

test('By Recipient FAIN column header displays the ascending indicator', () => {
  const html = renderToStaticMarkup(React.createElement(ContactsByRecipient, {
    selected: 'Recipient Example',
    path: '/contacts-by-recipient',
    assignmentsByFain: [],
  }));

  assert.match(html, /FAIN\s*↑/);
});
