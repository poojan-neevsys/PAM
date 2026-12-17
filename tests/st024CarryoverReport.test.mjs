import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const require = createRequire(import.meta.url);
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const ts = require('typescript');

const sourcePath = fileURLToPath(new URL('../src/CarryoverAlertsReport.tsx', import.meta.url));
const source = readFileSync(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX,
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
}).outputText;

const linkStub = ({ value }) => React.createElement('a', null, value);
const dependencyStubs = {
  './emptyValue': { EMPTY_VALUE: '—', orEmptyDash: (value) => value || '—' },
  './financialSummary': { formatUsd: (value) => `$${value}` },
  './MetricTrend': { MetricTrendLine: () => React.createElement('span', null, 'trend') },
  './Pager': {
    NoItemsMessage: () => React.createElement('p', null, 'No items available'),
    Pager: () => React.createElement('nav', null, 'pages'),
  },
  './RecordLinks': {
    ValueLink: linkStub,
    grantDetailHref: (id) => `/grants/${id}`,
    recipientDetailHref: (name) => `/recipients/${name}`,
  },
  './carryoverAlerts': { CARRYOVER_ALERT: 'Carryover Available' },
  './metricTrends': { TREND_DAYS_DEFAULT: 30 },
};

const exports = {};
const module = { exports };
const localRequire = (specifier) => dependencyStubs[specifier] ?? require(specifier);
new Function('require', 'exports', 'module', compiled)(localRequire, exports, module);
const { CarryoverAlertsReport } = module.exports;

function renderReport() {
  return renderToStaticMarkup(React.createElement(CarryoverAlertsReport, {
    rows: [],
    tile: { today: 1301, earlier: 1230 },
    paging: { win: { start: 0, end: 10 } },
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
