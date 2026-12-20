import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContactsByGrant } from '../dist/contactsByGrant/page.js';
import { GrantFilterForm } from '../dist/contactsByGrant/filterForm.js';

test('Grants page renders its Grants heading without Contacts tabs', () => {
  const html = renderToStaticMarkup(createElement(ContactsByGrant));
  assert.match(html, /<h1>Grants<\/h1>/);
  assert.doesNotMatch(html, /By Grant|By Recipient|By Contact/);
});

test('grant filters are rendered directly without a Filter menu toggle', () => {
  const html = renderToStaticMarkup(createElement(GrantFilterForm, {
    filters: {},
    action: '/grants',
    clearHref: '/grants?clear=1',
    saveAsHref: '/grants?saveFilter=1',
    manageHref: '/saved-filters',
  }));
  assert.doesNotMatch(html, /<details\b|<summary\b[^>]*>\s*Filter menu/);
  assert.match(html, /name="q"/);
  assert.match(html, /Grant Program/);
  assert.match(html, /Recipient/);
});
