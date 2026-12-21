import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContactsByGrant } from '../dist/contactsByGrant/page.js';
import { GrantMetricTiles } from '../dist/GrantMetricTilesView.js';
import { ObligationPeriodChart } from '../dist/ObligationPeriodChart.js';
import { metricTrend } from '../dist/metricTrends.js';

const tiles = {
  total: 12,
  alerts: [
    { key: 'drawdown', label: 'Drawdown', today: 10, earlier: 20 },
    { key: 'sf425', label: 'SF-425', today: 11, earlier: 21 },
    { key: 'third', label: 'Third', today: 12, earlier: 22 },
    { key: 'fourth', label: 'Fourth', today: 13, earlier: 23 },
  ],
};

function renderGrantsPage() {
  return renderToStaticMarkup(React.createElement(ContactsByGrant, {
    metricTiles: tiles,
    obligationCounts: { first: 1, middle: 2, last: 3, outside: 4 },
    renderers: {
      metricTiles: (data) => React.createElement(GrantMetricTiles, { tiles: data }),
      obligationChart: (props) => React.createElement(ObligationPeriodChart, props),
    },
  }));
}

test('AC1: Grants heading and info line with an info-circle icon are rendered', () => {
  const html = renderGrantsPage();
  assert.match(html, /<h1[^>]*>Grants<\/h1>/);
  assert.match(html, /class="home-info"/);
  assert.match(html, /<svg[^>]*aria-hidden="true"/);
  assert.match(html, /metrics below are based on active grants/);
});

test('AC2: metric tiles, obligation breakdown, and All Grants have separate card sections', () => {
  const html = renderGrantsPage();
  assert.match(html, /<section[^>]*aria-label="Grant metrics"[^>]*class="card"/);
  assert.match(html, /<section[^>]*id="obligation-period"[^>]*class="card"/);
  assert.match(html, /<section[^>]*id="all-grants"[^>]*class="card"/);
});

test('AC3: five metric tiles render inside one card and each tile retains its card border class', () => {
  const html = renderToStaticMarkup(React.createElement(GrantMetricTiles, { tiles }));
  assert.match(html, /<section[^>]*aria-label="Grant metrics"[^>]*class="card"/);
  const tileElements = [...html.matchAll(/<li\b[^>]*class="[^"]*\bcard\b[^"]*"/g)];
  assert.equal(tileElements.length, 5);
});

test('AC4: metric tiles do not show a Level: Grant line', () => {
  const html = renderToStaticMarkup(React.createElement(GrantMetricTiles, { tiles }));
  assert.doesNotMatch(html, /Level:\s*Grant/);
});

test('AC5: trend percentage has no sign inside its brackets', () => {
  const trend = metricTrend(19662, 72451, 30);
  assert.equal(trend.text, '↓ 52,789 (73%) vs. 30 days ago');
});
