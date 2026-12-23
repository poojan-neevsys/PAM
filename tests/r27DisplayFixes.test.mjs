import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { PaymentRequestsQueue, AlertBadges, applyQueueFilters, queueExportTable } = require('../dist/PaymentRequestsQueue.js');
const { RecipientAlertsReport } = require('../dist/RecipientAlertsReport.js');
const { formatDisplayDate } = require('../dist/displayFormat.js');
const { PAM_CSS } = require('../dist/layout.js');

function emptyFilters() {
  return {
    portfolio: [], region: [], grantProgram: [], programOffice: [], recipient: [], gsModule: [],
    gms: [], gmo: [], alert: [], decision: [], decisionBy: [], decisionOnFrom: [], decisionOnTo: [], keyword: [],
  };
}

function queueRow(overrides = {}) {
  return {
    id: 'r1', requestNumber: 1, alert: '', alertTags: [], fain: '', fainValues: [], recipient: '', recipientValues: [],
    receivedDate: '', dueDate: '', owners: '', portfolio: '', region: '', grantProgram: '', programOffice: '', gsModule: '',
    gms: '', gmo: '', decision: '', decisionBy: '', decisionOn: '', ...overrides,
  };
}

test('AC1: empty payment-request grid has one centered grey message and no item count', () => {
  const markup = renderToStaticMarkup(React.createElement(PaymentRequestsQueue, {
    rows: [], tab: 'active', filters: emptyFilters(), nowMs: 0,
  }));
  assert.equal((markup.match(/No items available/g) ?? []).length, 1);
  assert.doesNotMatch(markup, /\b0 items\b|\b0 item\b/);
  assert.match(PAM_CSS, /\[role=status\]\.grid-empty\{[^}]*text-align:center[^}]*color:var\(--muted\)/);
});

test('AC2: missing UEI expiration days render as the empty-value dash', () => {
  const row = {
    recipient: 'Recipient', named: false, alert: 'UEI Expired', activeGrants: 1, uei: 'ABC123',
    expirationDate: null, daysFromExpiration: null,
  };
  const markup = renderToStaticMarkup(React.createElement(RecipientAlertsReport, {
    view: 'uei', tiles: [], newTiles: [], trendDates: [], trend: [], rows: [row],
    filters: { portfolio: [], region: [], grantProgram: [], programOffice: [], recipientState: [], businessType: [], alert: [] },
    options: {}, paging: { win: { page: 1, pages: 1, start: 0, end: 1 }, pageSize: 10, formAction: '/reports/recipient-alerts', keep: [], hrefFor: () => '/reports/recipient-alerts' }, path: '/reports/recipient-alerts',
    viewHref: (view) => `/reports/recipient-alerts?view=${view}`,
  }));
  assert.match(markup, /Days from Expiration/);
  assert.match(markup, /–/);
  assert.doesNotMatch(markup, />null</);
});

test('AC3: SF-425 display date uses M/D/YYYY', () => {
  assert.equal(formatDisplayDate('2026-06-30'), '6/30/2026');
});

test('AC4: Closed Grant is excluded from alert tags, ALERT matches, and exports', () => {
  const row = queueRow({ alert: 'Closed Grant' });
  const badgeMarkup = renderToStaticMarkup(React.createElement(AlertBadges, { alerts: ['Closed Grant'] }));
  assert.doesNotMatch(badgeMarkup, /Closed Grant/);
  assert.equal(applyQueueFilters([row], 'active', { ...emptyFilters(), alert: ['Closed Grant'] }).length, 0);
  assert.equal(queueExportTable([row], false)[1][1], '');
});

test('AC4: Closed Grant is not offered as an ALERT filter option', () => {
  const row = queueRow({ alert: 'Closed Grant' });
  const filterChoices = {
    portfolio: [], region: [], grantProgram: [], programOffice: [], gsModule: [], alert: ['Closed Grant'],
  };
  const markup = renderToStaticMarkup(React.createElement(PaymentRequestsQueue, {
    rows: [row], tab: 'active', filters: emptyFilters(), nowMs: 0, filterChoices,
  }));
  assert.doesNotMatch(markup, /<option\b[^>]*>Closed Grant<\/option>/);
});
