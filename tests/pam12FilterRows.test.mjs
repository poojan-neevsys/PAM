import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FILTER_ROW_STYLE } from '../dist/ReportGridControls.js';
import { FilterIconButtons, GridFilterSelect } from '../dist/gridControls.js';

test('shared filter rows use equal-width columns and reserve the last column for icons', () => {
  assert.equal(FILTER_ROW_STYLE.display, 'grid');
  assert.equal(FILTER_ROW_STYLE.gridTemplateColumns, 'repeat(6, minmax(0, 1fr)) minmax(128px, max-content)');
});

test('shared filter controls render the three icon links at the end of the first row', () => {
  const markup = renderToStaticMarkup(React.createElement(FilterIconButtons, {
    idPrefix: 'test-grid',
    exportHref: '/export',
    savedFiltersHref: '/saved-filters',
    refreshHref: '/report',
  }));
  assert.match(markup, /id="test-grid-export"[^>]*href="\/export"/);
  assert.match(markup, /id="test-grid-saved-filters"[^>]*href="\/saved-filters"/);
  assert.match(markup, /id="test-grid-refresh"[^>]*href="\/report"/);
  assert.match(markup, /grid-column:7/);
  assert.match(markup, /grid-row:1/);
});

test('shared filter boxes render a labeled control', () => {
  const markup = renderToStaticMarkup(React.createElement(GridFilterSelect, {
    id: 'portfolio', name: 'portfolio', label: 'Portfolio', selected: '', options: [],
  }));
  assert.match(markup, /class="pam-filter-box"/);
  assert.match(markup, /<label[^>]*for="portfolio"[^>]*>Portfolio<\/label>/);
});
