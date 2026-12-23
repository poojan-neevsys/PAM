import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContactsByContact } from '../dist/ContactsByContact.js';

function render(props = {}) {
  return renderToStaticMarkup(createElement(ContactsByContact, props));
}

function tagWith(html, tagName, attribute, value) {
  const escapedValue = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = html.match(new RegExp(`<${tagName}\\b(?=[^>]*\\b${attribute}="${escapedValue}")[^>]*>`));
  assert.ok(match, `expected ${tagName} with ${attribute}=${value}`);
  return match[0];
}

test('Contacts List is a left card with an approximately 73% basis', () => {
  const html = render();
  const listCard = tagWith(html, 'section', 'aria-labelledby', 'contacts-list-heading');
  const aside = tagWith(html, 'aside', 'aria-label', 'Contact Stats');

  assert.match(listCard, /class="card"/);
  assert.match(listCard, /flex:\s*0 0 calc\(73% - 12px\)/);
  assert.ok(html.indexOf(listCard) < html.indexOf(aside));
});

test('Contact Stats and Source System Breakdown are stacked in that order', () => {
  const html = render();
  const aside = tagWith(html, 'aside', 'aria-label', 'Contact Stats');
  const statsHeading = html.indexOf('id="contact-stats-heading"');
  const breakdownHeading = html.indexOf('id="source-breakdown-heading"');

  assert.match(aside, /flex-direction:\s*column/);
  assert.ok(statsHeading >= 0);
  assert.ok(breakdownHeading > statsHeading);
});

test('saved-filter chips link to their values while retaining the current scope', () => {
  const html = render({
    scope: 'all',
    savedFilters: [
      { id: 1, name: 'Northern grants', filters: { region: 'North & East', contactType: 'Grantor' } },
      { id: 2, name: 'Recipients', filters: { contactType: 'Recipient' } },
    ],
  });

  assert.match(html, /MY FILTERS/);
  const chipLinks = [...html.matchAll(/<a\b([^>]*)>(.*?)<\/a>/g)]
    .map(([, attributes, text]) => ({ attributes, text }))
    .filter(({ attributes }) => /href="\/contacts-by-contact\?/.test(attributes) && !/aria-label="Refresh"|class="sort-button"/.test(attributes));
  assert.equal(chipLinks.length, 2);
  assert.deepEqual(chipLinks.map(({ text }) => text), ['Northern grants', 'Recipients']);

  const firstHref = chipLinks[0].attributes.match(/href="([^"]*)"/)[1].replaceAll('&amp;', '&');
  const firstUrl = new URL(firstHref, 'http://localhost');
  assert.equal(firstUrl.searchParams.get('scope'), 'all');
  assert.equal(firstUrl.searchParams.get('region'), 'North & East');
  assert.equal(firstUrl.searchParams.get('contactType'), 'Grantor');
});
