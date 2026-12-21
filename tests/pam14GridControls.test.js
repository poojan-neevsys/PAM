const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { GridFilterSelect, FilterSearchBox, FilterIconButtons } = require('../dist/gridControls.js');

function render(element) {
  return renderToStaticMarkup(element);
}

test('filter box presents label, spaced divider, and empty value', () => {
  const html = render(React.createElement(GridFilterSelect, {
    id: 'portfolio', name: 'portfolio', label: 'Portfolio', multiple: true,
    selected: [], options: [],
  }));
  assert.match(html, /Portfolio[\s\S]*pam-filter-divider[\s\S]*\|[\s\S]*Any/);
  assert.match(html, /data-empty="true"/);
  assert.match(html, /data-empty=\\?"true\\?"\] \.pam-filter-clear\{display:none/);
});

test('dropdown options have checkmarks and row and hover styling', () => {
  const html = render(React.createElement(GridFilterSelect, {
    id: 'region', name: 'region', label: 'Region', multiple: true,
    selected: [], options: [{ value: 'north', label: 'North' }],
  }));
  assert.match(html, /class="pam-filter-option"/);
  assert.match(html, /class="pam-filter-check"[^>]* aria-hidden="true">✓/);
  assert.match(html, /\.pam-filter-option\{[^}]*height:28px[^}]*font-size:12px/);
  assert.match(html, /\.pam-filter-option:hover\{background:#F2F2F2;border-color:#D4D4D4/);
});

test('dropdown search appears only for flagged filters and has its magnifier and placeholder', () => {
  const plain = render(React.createElement(GridFilterSelect, {
    id: 'portfolio', name: 'portfolio', label: 'Portfolio', multiple: true,
    selected: [], options: [],
  }));
  assert.doesNotMatch(plain, /placeholder="Search"/);

  const searchable = render(React.createElement(GridFilterSelect, {
    id: 'gms', name: 'gms', label: 'GMS', multiple: true, search: true,
    selected: [], options: [],
  }));
  assert.match(searchable, /placeholder="Search"/);
  assert.match(searchable, /class="pam-filter-search"[\s\S]*?<svg/);
});

test('keyword search has a magnifier and italic grey placeholder styling', () => {
  const html = render(React.createElement(FilterSearchBox, { id: 'keyword', value: '' }));
  assert.match(html, /<svg[^>]*viewBox="0 0 24 24"/);
  assert.doesNotMatch(html, /⌕/);
  assert.match(html, /placeholder="Search using keywords\.\.\."/);
  assert.match(html, /\.pam-keyword-input::placeholder\{font-style:italic;color:#9B9C9B/);
});

test('dropdown selection handler submits the form when a checkbox changes', () => {
  const html = render(React.createElement(GridFilterSelect, {
    id: 'region', name: 'region', label: 'Region', multiple: true,
    selected: [], options: [],
  }));
  assert.match(html, /addEventListener\('change'/);
  assert.match(html, /sub\(t\.form\)/);
  assert.match(html, /requestSubmit\(\)/);
});

test('saved filters control opens with all three actions', () => {
  const html = render(React.createElement(FilterIconButtons, {
    idPrefix: 'grid', savedFiltersHref: '/saved-filters', clearHref: '/clear', saveAsHref: '/save',
  }));
  assert.match(html, /<details class="pam-filter-menu"/);
  assert.match(html, /width:28px;height:28px/);
  assert.match(html, /<svg[^>]*viewBox="0 0 24 24"/);
  assert.match(html, /Clear Filters/);
  assert.match(html, /Save Filters As…/);
  assert.match(html, /Manage My Filters/);
});
