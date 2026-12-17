import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GridFilterSelect } from '../dist/gridControls.js';

test('GridFilterSelect renders a labeled single select with an All option and selected value', () => {
  const html = renderToStaticMarkup(React.createElement(GridFilterSelect, {
    id: 'portfolio',
    name: 'portfolio',
    label: 'Portfolio',
    selected: 'North',
    options: [{ value: 'North', label: 'North' }],
  }));

  assert.match(html, /<label for="portfolio">Portfolio<\/label>/);
  assert.match(html, /<option value="">All<\/option>/);
  assert.match(html, /<option value="North" selected="">North<\/option>/);
});

test('GridFilterSelect renders a labeled multi-select with selected values and no All option', () => {
  const html = renderToStaticMarkup(React.createElement(GridFilterSelect, {
    multiple: true,
    id: 'region',
    name: 'region',
    label: 'Region',
    selected: ['East'],
    options: [{ value: 'East', label: 'Eastern Region' }],
  }));

  assert.match(html, /<label for="region">Region<\/label>/);
  assert.match(html, /<select id="region" name="region" multiple="">/);
  assert.match(html, /<option value="East" selected="">Eastern Region<\/option>/);
  assert.doesNotMatch(html, />All<\/option>/);
});

