import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FfrReportsSection, PostAwardAmendmentsSection } from '../dist/contactsByGrant/sections.js';
import { GrantDetailRightRail } from '../dist/GrantDetailRightRail.js';
import { AlertCards } from '../dist/PaymentRequestDetail.js';
import { Sf425Store } from '../dist/stores/sf425.js';

const html = (element) => renderToStaticMarkup(element);

function report(overrides = {}) {
  return {
    documentNumber: '01CH01166305',
    reportingPeriod: '8/31/2026',
    frequency: 'FINAL',
    dueDate: '11/29/2026',
    submitted: false,
    submitDate: '',
    agencyReviewDate: '',
    status: 'REPORT CERTIFIED',
    receivedDate: '',
    reviewStatus: '',
    reviewer: '',
    daysInReview: null,
    complianceStatus: '',
    alerts: [],
    ...overrides,
  };
}

test('Financial Report title, tabs, ordered columns, sort indicator and count', () => {
  const markup = html(React.createElement(FfrReportsSection, {
    grantId: 12,
    reports: [report()],
    showAll: false,
  }));
  assert.match(markup, /<h2[^>]*>Financial Report<\/h2>/);
  assert.match(markup, />ACTIVE<\/a>/);
  assert.match(markup, />ALL<\/a>/);
  const headers = [
    'Document Number', 'Alerts', 'Reporting Period', 'Reporting Frequency',
    'Report Due Date', 'Report Submit Date', 'Agency Review Date', 'Report Status',
  ];
  let previous = -1;
  for (const header of headers) {
    const position = markup.indexOf(header, markup.indexOf('<thead'));
    assert.ok(position > previous, `expected ${header} in column order`);
    previous = position;
  }
  assert.match(markup, /Document Number[^<]*<span[^>]*>↓<\/span>/);
  assert.match(markup, /<strong>1<\/strong> items/);
  assert.match(markup, /Report Status<\/th>/);
  assert.match(markup, /style="text-align:right"[^>]*>Report Status/);
});

test('PAA card has the requested title and a navy-filled ALL tab', () => {
  const markup = html(React.createElement(PostAwardAmendmentsSection, {
    grantId: 12,
    rows: [],
    showAll: false,
  }));
  assert.match(markup, /<h2[^>]*>Post-Award Amendments \(PAA\)<\/h2>/);
  assert.match(markup, /<a[^>]*background:#1f3864[^>]*>ALL<\/a>/);
});

test('Grant Detail rail card is titled Alerts', () => {
  const markup = html(React.createElement(GrantDetailRightRail, {
    assignments: [],
    rail: {
      alerts: [], recipient: '', recipientState: '', ein: '', uei: '',
      ueiRegistrationStatus: '', ueiExpirationDate: '',
      activity: {
        entries: [], total: 0, win: { page: 1, pages: 1, start: 0, end: 0 }, newestFirst: true, eventType: '', eventTypes: [],
        sortKeep: [], filterKeep: [], formAction: '/grants/12', hrefFor: (page) => `/grants/12?page=${page}`,
      },
    },
  }));
  assert.match(markup, /<h2[^>]*>Alerts<\/h2>/);
});

test('alert rows use the light-red treatment and a red filled exclamation circle', () => {
  const markup = html(React.createElement(AlertCards, { alerts: ['SF-425 Review 14+ Days'] }));
  assert.match(markup, /background:#FFF5F5/);
  assert.match(markup, /border-left:4px solid #DE0037/);
  assert.match(markup, /<circle[^>]*fill="#DE0037"/);
  assert.match(markup, /fill="#ffffff"/);
  assert.match(markup, /data-icon="exclamation-circle"/);
});

function storeWithRows(rows) {
  const store = Object.create(Sf425Store.prototype);
  let query = '';
  store.db = {
    prepare(sql) {
      query = sql;
      return { all: () => rows };
    },
  };
  return { store, getQuery: () => query };
}

const dbRow = (overrides = {}) => ({
  documentNumber: '01CH01166305',
  reportingPeriod: '8/31/2026',
  frequency: 'FINAL',
  dueDate: '2020-01-01',
  submitted: 1,
  submitDate: '',
  agencyReviewDate: '',
  status: '',
  receivedDate: '',
  reviewStatus: '',
  reviewer: '',
  daysInReview: null,
  complianceStatus: '',
  ...overrides,
});

test('ACTIVE keeps submitted reports with an SF-425 alert and orders by document number descending', () => {
  const { store, getQuery } = storeWithRows([dbRow()]);
  const active = store.listFfrReports(12);
  assert.equal(active.length, 1);
  assert.equal(active[0].submitted, true);
  assert.ok(active[0].alerts.length > 0);
  assert.match(getQuery(), /ORDER BY document_number DESC/);
});

test('alerts are calculated independently for reports sharing a document number', () => {
  const { store } = storeWithRows([
    dbRow({ dueDate: '2020-01-01', submitted: 0, submitDate: '' }),
    dbRow({ dueDate: '2999-01-01', submitted: 0, submitDate: '' }),
  ]);
  const rows = store.listFfrReports(12, true);
  assert.equal(rows.length, 2);
  assert.ok(rows[0].alerts.length > 0);
  assert.deepEqual(rows[1].alerts, []);
});
