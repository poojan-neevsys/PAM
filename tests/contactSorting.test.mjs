import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContactsByContact } from '../dist/ContactsByContact.js';
import { sortContactRows } from '../dist/stores/contacts.js';

test('sorts contact rows case-insensitively in both directions and leaves empty values last', () => {
  const rows = [
    { name: 'b' },
    { name: 'A' },
    { name: '   ' },
    { name: 'a' },
  ];

  assert.deepEqual(sortContactRows(rows, { key: 'name', dir: 'asc' }).map((row) => row.name), ['A', 'a', 'b', '   ']);
  assert.deepEqual(sortContactRows(rows, { key: 'name', dir: 'desc' }).map((row) => row.name), ['b', 'A', 'a', '   ']);
});

test('renders one active sort arrow and sort links that retain search, filters, and scope', () => {
  const html = renderToStaticMarkup(createElement(ContactsByContact, {
    result: {
      rows: [],
      stats: { totalGrantorContacts: 0, totalRecipientContacts: 0, averageContactsPerRecipient: 0 },
      sourceBreakdown: [],
    },
    filters: { portfolio: 'North' },
    scope: 'all',
    keyword: 'contact query',
    sort: { key: 'name', dir: 'asc' },
  }));

  const headerCells = [...html.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map((match) => match[1]);
  const arrowCells = headerCells.filter((cell) => /[↑↓]/.test(cell));
  assert.equal(arrowCells.length, 1);
  assert.match(arrowCells[0], /Name/);

  const sortHrefs = [...html.matchAll(/<a\b[^>]*href="([^"]*sort=[^"]*)"[^>]*>/g)].map((match) => match[1]);
  assert.ok(sortHrefs.length > 0);
  for (const encodedHref of sortHrefs) {
    const url = new URL(encodedHref.replaceAll('&amp;', '&'), 'http://localhost');
    assert.equal(url.searchParams.get('q'), 'contact query');
    assert.equal(url.searchParams.get('portfolio'), 'North');
    assert.equal(url.searchParams.get('scope'), 'all');
    assert.equal(url.searchParams.has('page'), false);
  }
});