import test from 'node:test';
import assert from 'node:assert/strict';
import { CarryoverAlertsReport } from '../dist/CarryoverAlertsReport.js';
import { PaymentRequestAlertsReport } from '../dist/PaymentRequestAlertsReportView.js';

function elements(node, predicate, found = []) {
  if (Array.isArray(node)) {
    for (const child of node) elements(child, predicate, found);
    return found;
  }
  if (!node || typeof node !== 'object') return found;
  if (predicate(node)) found.push(node);
  elements(node.props?.children, predicate, found);
  return found;
}

function paymentReport(tiles = []) {
  return PaymentRequestAlertsReport({
    rows: [],
    tiles,
    statusChart: [],
    decisionChart: [],
    tab: 'active',
    tabHref: () => '/reports/payment-request-alerts',
    filters: {},
    options: {
      portfolio: [], region: [], grantProgram: [], programOffice: [], gsModule: [],
      status: [], gms: [], gmo: [], alert: [], decision: [], decisionBy: [],
    },
    paging: { win: { start: 0, end: 0 } },
    path: '/reports/payment-request-alerts',
  });
}

test('a total payment-request tile appears full-width before the other summary tiles', () => {
  const report = paymentReport([
    { label: 'Overdue', count: 2 },
    { label: 'Total Requests', count: 5 },
  ]);
  const list = elements(report, (node) => node.type === 'ul' && node.props['aria-label'] === 'Payment request alert totals')[0];
  const tiles = elements(list, (node) => node.type === 'li');
  assert.equal(tiles[0].props.className, 'tile-total');
  assert.equal(tiles.length, 2);
});

test('report page titles match their menu labels', () => {
  const carryover = CarryoverAlertsReport({
    rows: [],
    tile: { today: 0, earlier: 0 },
    paging: { win: { start: 0, end: 0 } },
    controls: {},
  });
  const carryoverTitle = elements(carryover, (node) => node.type === 'h1')[0];
  const paymentTitle = elements(paymentReport(), (node) => node.type === 'h1')[0];
  assert.equal(carryoverTitle.props.children, 'Carryover Alerts');
  assert.equal(paymentTitle.props.children, 'Payment Request Alerts');
});
