import assert from 'node:assert/strict';
import test from 'node:test';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PaymentRequestAlertsReport } from '../dist/PaymentRequestAlertsReportView.js';
import { chartColor } from '../dist/chartPalette.js';
import { gridPaging } from '../dist/Pager.js';
import {
  paymentRequestAlertTiles,
  paymentRequestStatusBreakdown,
  PR_DEFAULT_ALERTS,
} from '../dist/paymentRequestAlertsReport.js';
import { PMT_REQ_TAGS } from '../dist/paymentRequestAlerts.js';

function renderReport() {
  const filters = {
    portfolio: [], region: [], grantProgram: [], programOffice: [], recipient: [],
    gsModule: [], status: [], gms: [], gmo: [], alert: [], decision: [],
    decisionBy: [], decisionOnFrom: '', decisionOnTo: '',
  };
  const options = {
    portfolio: ['A'], region: ['A'], grantProgram: ['A'], programOffice: ['A'], recipient: ['A'],
    gsModule: ['A'], status: ['A'], gms: ['A'], gmo: ['A'], alert: ['A'], decision: ['A'], decisionBy: ['A'],
  };
  const paging = gridPaging(new URLSearchParams(), '/reports/payment-request-alerts', 0, 20);
  return renderToStaticMarkup(createElement(PaymentRequestAlertsReport, {
    rows: [],
    tiles: paymentRequestAlertTiles([]),
    statusChart: [],
    decisionChart: [],
    tab: 'active',
    tabHref: (tab) => `?tab=${tab}`,
    filters,
    options,
    paging,
    path: '/reports/payment-request-alerts',
  }));
}

test('Payment Requests title and filters are rendered without a Status control', () => {
  const html = renderReport();
  assert.match(html, /<h1>Payment Requests<\/h1>/);
  // Each filter is a checklist (the options hold one value each), so the filter names are those of its checkboxes.
  const names = [...html.matchAll(/<input type="checkbox" name="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(names, ['portfolio', 'region', 'grantProgram', 'programOffice', 'recipient', 'gsModule', 'gms', 'gmo', 'alert']);
  assert.doesNotMatch(html, /\bname="status"/);
});

test('default Payment Requests alerts include the four requested alert tags', () => {
  assert.deepEqual([...PR_DEFAULT_ALERTS], [
    PMT_REQ_TAGS.needsRouting,
    PMT_REQ_TAGS.overdue,
    PMT_REQ_TAGS.dueSoon,
    PMT_REQ_TAGS.pending,
  ]);
});

test('Payment Requests tiles use the requested labels', () => {
  assert.deepEqual(paymentRequestAlertTiles([]).map((tile) => tile.label), [
    'Total Active Payment Requests',
    'Payment Requests Needs Routing',
    'Payment Requests Overdue',
    'Payment Requests Due Soon',
  ]);
  const html = renderReport();
  assert.doesNotMatch(html, /tile-total/);
});

test('breakdown labels and segment colors match the Payment Requests specification', () => {
  const statuses = ['In Progress', 'Needs Routing', 'Overdue', 'Due Soon', 'Approved', 'Rejected', 'Cancelled'];
  const rows = statuses.map((status) => ({ status }));
  const breakdown = paymentRequestStatusBreakdown(rows);
  assert.deepEqual(breakdown.map((item) => item.label), [
    'In Progress', 'PmtReq Needs Routing', 'PmtReq Overdue', 'PmtReq Due Soon', 'Approved', 'Rejected', 'Cancelled',
  ]);
  assert.deepEqual(breakdown.map((item, index) => chartColor(item.label, index)), [
    '#507847', '#82C272', '#00A88F', '#005FAA', '#2E6276', '#0087AC', '#9D9D9D',
  ]);
});

test('archived decision colors match the specified Approved and Cancelled colors', () => {
  assert.equal(chartColor('Approved', 0), '#2E6276');
  assert.equal(chartColor('Cancelled', 1), '#9D9D9D');
});
