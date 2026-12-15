import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CombinedMetricsPage } from '../dist/CombinedMetricsPage.js';

test('renders the alert view and the user view when provided', () => {
  const html = renderToStaticMarkup(
    createElement(CombinedMetricsPage, { alerts: 'Alert content', users: 'User content' })
  );

  assert.match(html, /Alert content/);
  assert.match(html, /User Metrics/);
  assert.match(html, /User content/);
});

test('omits the user metrics section when no user view is provided', () => {
  const html = renderToStaticMarkup(createElement(CombinedMetricsPage, { alerts: 'Alert content' }));

  assert.match(html, /Alert content/);
  assert.doesNotMatch(html, /User Metrics/);
});
