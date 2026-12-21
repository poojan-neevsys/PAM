import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PaymentReviewInboxes, grantProgramLabel } from '../dist/PaymentReviewInboxes.js';
import { grantProgramCodesByName } from '../dist/paymentReviewInbox.js';

const group = {
  grantProgram: 'Example Program',
  emails: ['owner@example.gov'],
  lastUpdatedBy: '',
  lastUpdatedAt: '',
};

function renderGrid(props = {}) {
  return renderToStaticMarkup(
    createElement(PaymentReviewInboxes, {
      groups: [group],
      notice: '',
      ...props,
    }),
  );
}

test('AC1: renders the inbox grid as a white card with the required title', () => {
  const html = renderGrid();
  assert.match(html, /<section[^>]*style="[^"]*background:#FFFFFF/);
  assert.match(html, /All Payment Review Inboxes/);
});

test('AC2: renders search, the Any grant-program filter, SEARCH, Saved filters and Refresh without Export', () => {
  const html = renderGrid();
  assert.match(html, /<input[^>]*name="q"[^>]*type="search"/);
  assert.match(html, /<input[^>]*name="program"[^>]*placeholder="Any"/);
  assert.match(html, /<button[^>]*>SEARCH<\/button>/);
  assert.match(html, /Saved filters/);
  assert.match(html, /aria-label="Refresh the Payment Review Inboxes"/);
  assert.doesNotMatch(html, /Export/);
});

test('AC3: uses Payment Review Inbox as the inbox column header', () => {
  assert.match(renderGrid(), /<th scope="col">Payment Review Inbox<\/th>/);
});

test('AC4: maps reference-list values to uppercase CODE - NAME labels', () => {
  const codes = grantProgramCodesByName(['EX - Example Program', 'NO SEPARATOR']);
  assert.equal(grantProgramLabel('Example Program', codes), 'EX - EXAMPLE PROGRAM');
});

test('AC6: ends each row with the pencil-square edit control and required tooltip', () => {
  const html = renderGrid();
  assert.match(html, /title="Update this Grant Program Routing"/);
  assert.match(html, /<svg[^>]*aria-hidden="true"[^>]*>/);
  assert.match(html, /<\/svg><\/a><\/td><\/tr>/);
});
