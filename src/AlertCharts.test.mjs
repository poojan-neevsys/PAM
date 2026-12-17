import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
// The built module (npm run build): it resolves AlertCharts' own imports such as ./chartPalette.
const { AlertCharts } = require('../dist/AlertCharts.js');

test('chart tooltips and legend use the same label and value', () => {
  const html = renderToStaticMarkup(React.createElement(AlertCharts, {
    items: [{ label: 'UEI Expired', value: 2, href: '/home?alert=UEI', selected: false }],
  }));

  assert.ok(html.includes('<title>UEI Expired: 2</title>'));
  assert.ok(html.includes('>UEI Expired: 2</a>'));
});

test('chart links use the supplied filter URL and the note is rendered verbatim', () => {
  const note = 'Hover over the data visualizations to view tooltips containing labels and their associated values.';
  const html = renderToStaticMarkup(React.createElement(AlertCharts, {
    items: [{ label: 'UEI Expired', value: 2, href: '/home?alert=UEI', selected: true }],
  }));

  assert.ok(html.includes('href="/home?alert=UEI"'));
  assert.ok(html.includes(note));
});
