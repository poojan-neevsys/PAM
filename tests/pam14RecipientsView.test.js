import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RecipientGrid } from '../dist/RecipientGridView.js';
import { RecipientMetricsPanel } from '../dist/RecipientMetricsView.js';

const metrics = {
  total: 4,
  averageGrants: 1.25,
  businessTypes: [{ label: 'Small', count: 4 }],
  ueiStatuses: [
    { label: 'Expiring 120 Days', count: 1 },
    { label: 'Expiring 60 Days', count: 1 },
    { label: 'Expiring 30 Days', count: 1 },
    { label: 'Expired', count: 1 },
  ],
};

function grid(tab = 'active', filters = {}) {
  return renderToStaticMarkup(React.createElement(RecipientGrid, {
    rows: [],
    tab,
    tabHref: (nextTab) => `/recipients?tab=${nextTab}`,
    filters,
    keyword: '',
    options: {},
    path: '/recipients',
    metrics,
  }));
}

test('recipient metrics use separate cards and the specified UEI colors and labels', () => {
  const html = renderToStaticMarkup(React.createElement(RecipientMetricsPanel, { metrics }));
  assert.equal((html.match(/class="card"/g) ?? []).length, 3);
  for (const color of ['#507847', '#82C272', '#00A88F', '#0087AC']) assert.ok(html.includes(color));
  for (const label of [
    'UEIs Expiring in 120 Days',
    'UEIs Expiring in 60 Days',
    'UEIs Expiring in 30 Days',
    'UEI Expired',
  ]) assert.ok(html.includes(label));
});

test('UEI donut segments and legend link to an alert and clicking the selected alert clears it', () => {
  const activeHtml = grid('active');
  assert.match(activeHtml, /href="\/recipients\?tab=active&amp;alert=UEI\+Expired"/);
  const selectedHtml = grid('active', { alert: ['UEI Expired'] });
  assert.match(selectedHtml, /href="\/recipients\?tab=active"/);
});

test('recipient filters render in two rows of the required grid widths', () => {
  const html = grid();
  assert.match(html, /grid-template-columns:repeat\(5,minmax\(0,1fr\)\) auto/);
  assert.match(html, /grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
  const labels = ['Portfolio', 'Region', 'Grant Program', 'Program Office', 'State/Territory', 'Business Type', 'Note Tag', 'Task Status', 'Alert'];
  let previous = -1;
  for (const label of labels) {
    const position = html.indexOf(label);
    assert.ok(position > previous, `${label} should follow the preceding filter`);
    previous = position;
  }
});

test('export is present on the ACTIVE tab and absent on the ALL tab', () => {
  assert.match(grid('active'), /\/recipients\/export\?/);
  assert.doesNotMatch(grid('all'), /\/recipients\/export\?/);
});
