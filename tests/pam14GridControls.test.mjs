import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReportFilterForm, NO_REPORT_CONTROLS } from '../dist/ReportGridControls.js';
import { naturalCompare, portfolioLabel } from '../dist/gridControls.js';

test('ReportFilterForm renders ordered filter keys in shared row columns', () => {
  const html = renderToStaticMarkup(createElement(ReportFilterForm, {
    gridKey: 'example',
    gridName: 'Example',
    path: '/example',
    clearHref: '/example',
    controls: NO_REPORT_CONTROLS,
    rows: [['first', 'second'], ['third']],
    boxes: {
      first: createElement('span', null, 'First box'),
      second: createElement('span', null, 'Second box'),
      third: createElement('span', null, 'Third box'),
    },
  }));

  assert.ok(html.indexOf('First box') < html.indexOf('Second box'));
  assert.ok(html.indexOf('Second box') < html.indexOf('Third box'));
  assert.match(html, /grid-template-columns:repeat\(3, minmax\(0, 1fr\)\) minmax\(128px, max-content\)/);
  assert.match(html, /grid-row:2;grid-column:1/);
});

test('portfolio labels use the Appian acronym and full name', () => {
  assert.equal(portfolioLabel('FAMILY PROTECTION & RESILIENCE'), 'FPR - FAMILY PROTECTION & RESILIENCE');
  assert.equal(portfolioLabel('SCHOOL READINESS'), 'SR - SCHOOL READINESS');
});

test('region comparison uses numeric ordering', () => {
  assert.ok(naturalCompare('Region 2', 'Region 10') < 0);
  assert.ok(naturalCompare('Region 1', 'Region 2') < 0);
});
