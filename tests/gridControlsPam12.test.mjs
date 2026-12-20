import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GridFilterSelect } from '../dist/gridControls.js';
import { ReportFilterForm } from '../dist/ReportGridControls.js';

function renderFilter(props) {
  return renderToStaticMarkup(React.createElement(GridFilterSelect, props));
}

test('AC1: filter summary shows its label, selected value, clear control, and caret', () => {
  const html = renderFilter({
    id: 'region',
    name: 'region',
    label: 'Region',
    multiple: true,
    selected: ['east'],
    options: [{ value: 'east', label: 'Eastern Region' }],
  });

  assert.match(html, /pam-filter-label[^>]*>Region<\/span>/);
  assert.match(html, /pam-filter-text[^>]*>Eastern Region<\/span>/);
  assert.match(html, /data-filter-clear="region"/);
  assert.match(html, /pam-filter-caret/);
  assert.match(html, /text-overflow:ellipsis/);
  assert.match(html, /text-transform:uppercase/);

  const emptyHtml = renderFilter({
    id: 'region',
    name: 'region',
    label: 'Region',
    multiple: true,
    selected: [],
    options: [{ value: 'east', label: 'Eastern Region' }],
  });
  assert.match(emptyHtml, />Any</);
  assert.match(emptyHtml, /data-empty="true"/);
});

test('AC2: filters offer a searchable checklist rather than a native select list', () => {
  const html = renderFilter({
    id: 'status',
    name: 'status',
    label: 'Status',
    selected: 'open',
    options: [{ value: 'open', label: 'Open' }],
  });

  assert.doesNotMatch(html, /<select\b/);
  assert.match(html, /type="search"/);
  assert.match(html, /type="checkbox"/);
});

test('AC3: apply text and clear link are adjacent', () => {
  const html = renderToStaticMarkup(React.createElement(ReportFilterForm, {
    gridKey: 'report',
    gridName: 'Report',
    path: '/report',
    clearHref: '/report',
  }));

  assert.match(html, /<button\b[^>]*>Apply Filters<\/button>\s*<a\b[^>]*>Clear Filters<\/a>/);
});
