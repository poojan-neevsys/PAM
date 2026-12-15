import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  filterPaymentRequestAlertRows,
  paymentRequestAlertTabRows,
} = require('../dist/paymentRequestAlertsReport.js');

function row(requestId, { decided = false, decisionOn = '' } = {}) {
  return {
    id: 1,
    requestId,
    fains: [],
    recipients: [],
    alerts: [],
    receivedDate: '',
    dueDate: '',
    owners: '',
    status: decided ? 'Approved' : 'In Progress',
    decided,
    decision: decided ? 'Approved' : '',
    decisionBy: '',
    decisionOn,
    portfolio: '',
    region: '',
    grantProgram: '',
    programOffice: '',
    gsModule: '',
    gms: [],
    gmo: [],
    tags: [],
  };
}

function filters(overrides = {}) {
  return {
    portfolio: [], region: [], grantProgram: [], programOffice: [], gsModule: [],
    status: [], gms: [], gmo: [], alert: [], decision: [], decisionBy: [],
    decisionOnFrom: '', decisionOnTo: '',
    ...overrides,
  };
}

test('Active tab excludes decided requests while All retains them', () => {
  const rows = [row('active'), row('archived', { decided: true })];

  assert.deepEqual(paymentRequestAlertTabRows(rows, 'active').map((r) => r.requestId), ['active']);
  assert.deepEqual(paymentRequestAlertTabRows(rows, 'all').map((r) => r.requestId), ['active', 'archived']);
});

test('All-tab Decision On date range includes both boundary days', () => {
  const rows = [
    row('before', { decided: true, decisionOn: '2026-01-09' }),
    row('from', { decided: true, decisionOn: '2026-01-10' }),
    row('to', { decided: true, decisionOn: '2026-01-20' }),
    row('after', { decided: true, decisionOn: '2026-01-21' }),
  ];

  const result = filterPaymentRequestAlertRows(rows, 'all', filters({
    decisionOnFrom: '2026-01-10',
    decisionOnTo: '2026-01-20',
  }));

  assert.deepEqual(result.map((r) => r.requestId), ['from', 'to']);
});
