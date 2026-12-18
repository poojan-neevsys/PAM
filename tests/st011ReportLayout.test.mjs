import { createRequire } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { PAM_CSS } = require('../dist/layout.js');
const { PaymentRequestAlertsReport } = require('../dist/PaymentRequestAlertsReportView.js');

const filterKeys = ['portfolio', 'region', 'grantProgram', 'programOffice', 'gsModule', 'status', 'gms', 'gmo', 'alert', 'decision', 'decisionBy'];

function renderReport() {
  return renderToStaticMarkup(createElement(PaymentRequestAlertsReport, {
    rows: [],
    tiles: [],
    statusChart: [],
    decisionChart: [],
    tab: 'active',
    tabHref: (tab) => `/reports/payment-requests?tab=${tab}`,
    filters: { ...Object.fromEntries(filterKeys.map((k) => [k, []])), decisionOnFrom: '', decisionOnTo: '' },
    options: Object.fromEntries(filterKeys.map((k) => [k, []])),
    paging: { win: { start: 0, end: 0, page: 1, pages: 1 }, pageSize: 20, formAction: '/reports/payment-requests', keep: [], hrefFor: () => '#' },
    path: '/reports/payment-requests',
  }));
}

test('payment request alerts place the main report and summary in the specified columns', () => {
  const report = renderReport();
  assert.match(report, /class="report-cols"/);
  assert.match(report, /class="report-main"/);
  assert.match(report, /class="report-side"/);
  assert.ok(PAM_CSS.includes('.report-cols{display:flex;gap:12px;align-items:flex-start;width:100%}'));
  assert.ok(PAM_CSS.includes('.report-main{flex:73 1 0;min-width:0}'));
  assert.ok(PAM_CSS.includes('.report-side{flex:26 1 0;min-width:0}'));
});
