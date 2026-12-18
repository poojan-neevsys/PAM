import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { CarryoverAlertsReport } = require('../dist/CarryoverAlertsReport.js');
const { gridPaging } = require('../dist/Pager.js');

function renderReport() {
  return renderToStaticMarkup(React.createElement(CarryoverAlertsReport, {
    rows: [],
    tile: { today: 1301, earlier: 1230 },
    paging: gridPaging(new URLSearchParams(), '/reports/carryover-alerts', 0, 10),
  }));
}

test('renders the Carryover filters and grid columns', () => {
  const html = renderReport();
  for (const label of [
    'Portfolio', 'Region', 'Grant Program', 'Program Office', 'Recipient',
    'GMM/MGM', 'GMS', 'GMO', 'PO', 'PAO', 'Alert',
  ]) {
    assert.ok(html.includes(`>${label}</label>`), `expected filter label ${label}`);
  }
  for (const column of [
    'FAIN', 'Recipient', 'Project Period', 'Days Until Project Period End Date',
    'Remaining Amount', 'Status', 'GMS', 'GMO', 'PO', 'PAO',
  ]) {
    assert.ok(html.includes(`>${column}</th>`), `expected grid column ${column}`);
  }
  assert.ok(html.includes('All Carryovers'));
  assert.ok(html.includes('Carryover Available'));
});

test('renders the Carryover Alerts tile in the side card', () => {
  const html = renderReport();
  assert.ok(html.includes('class="report-side"'));
  assert.ok(html.includes('Carryover Alerts'));
  assert.ok(html.includes('Grants with Available Carryover'));
  assert.ok(html.includes('1301'));
});
