import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SavedFiltersPage } from '../dist/SavedFilters.js';

test('renders the supplied saved filters and their default controls', () => {
  const html = renderToStaticMarkup(createElement(SavedFiltersPage, {
    filters: [
      { id: 1, name: 'Open grants', isDefault: true },
      { id: 2, name: 'West region', isDefault: false },
    ],
    notice: '',
  }));

  assert.match(html, /Open grants/);
  assert.match(html, /West region/);
  assert.match(html, /aria-label="Remove Open grants as default filter"/);
  assert.match(html, /aria-label="Set West region as default filter"/);
});

test('renders the delete confirmation with the selected name and both actions', () => {
  const html = renderToStaticMarkup(createElement(SavedFiltersPage, {
    filters: [{ id: 7, name: 'My filter', isDefault: false }],
    notice: '',
    deleting: { id: 7, name: 'My filter', isDefault: false },
  }));

  assert.match(html, /role="dialog"/);
  assert.match(html, /Delete Filter/);
  assert.match(html, /Delete saved filter My filter\?/);
  assert.match(html, />Cancel<\/button>/);
  assert.match(html, />Delete<\/button>/);
});
