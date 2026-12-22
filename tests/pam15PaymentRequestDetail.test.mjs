import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PaymentRequestDetail } from '../dist/PaymentRequestDetail.js';

function render(overrides = {}) {
  const props = {
    row: {
      id: 'request-1',
      requestNumber: 'PR-1',
      decision: '',
      dueDate: '2025-01-01T00:00:00Z',
      receivedDate: '2024-12-01T00:00:00Z',
      alerts: ['PmtReq Needs Routing', 'PmtReq Overdue'],
      alertTags: ['PmtReq Needs Routing', 'PmtReq Overdue'],
    },
    grants: [],
    tab: 'info',
    emails: [],
    events: [],
    status: 'Open',
    requestedAmount: '100',
    ownerEmails: [],
    nowMs: Date.UTC(2025, 0, 15, 20),
    ...overrides,
  };
  return renderToStaticMarkup(createElement(PaymentRequestDetail, props));
}

test('AC1: detail page does not render alert cards at the top or in Grant Summary', () => {
  const grant = {
    grantId: 'grant-1',
    ownerEmails: [],
    fain: 'FAIN-1',
    documentNumber: 'DOC-1',
    budgetStart: '',
    budgetEnd: '',
    projectPeriodStart: '',
    projectPeriodEnd: '',
    grantProgram: 'Program',
    fundingType: 'Discretionary',
    gsModule: '',
    portfolio: '',
  };
  const html = render({ grants: [grant] });
  assert.doesNotMatch(html, /class="alert-card"/);
  assert.match(html, /Grant Summary/);
});

test('AC2: overdue Needs Routing renders a red banner without a yellow needs-routing banner', () => {
  const html = render({
    status: 'Needs Routing',
    row: {
      id: 'request-1',
      requestNumber: 'PR-1',
      decision: '',
      dueDate: '2020-01-01T00:00:00Z',
      receivedDate: '2019-12-01T00:00:00Z',
    },
  });
  assert.match(html, /status-banner-red/);
  assert.doesNotMatch(html, /status-banner-yellow/);
});

test('AC3: Request Summary omits Status and shows Other Detail only for Other', () => {
  const ordinary = render({ requestReason: 'Travel', otherDetail: 'Extra information' });
  assert.doesNotMatch(ordinary, /<dt>Status<\/dt>/);
  assert.doesNotMatch(ordinary, /Other Detail/);

  const other = render({ requestReason: '  OTHER  ', otherDetail: 'Extra information' });
  assert.match(other, /Other Detail/);
  assert.match(other, /Extra information/);
});

test('AC4: Attachments is hidden when empty and shown in a card when present', () => {
  const empty = render({ attachments: [] });
  assert.doesNotMatch(empty, /aria-labelledby="pr-attachments"/);

  const populated = render({
    attachments: [{ id: 'file-1', fileName: 'receipt.pdf', contentType: 'application/pdf', sizeBytes: 12 }],
  });
  assert.match(populated, /<section\b(?=[^>]*\bclass="card")(?=[^>]*\baria-labelledby="pr-attachments")[^>]*>/);
  assert.match(populated, /receipt\.pdf/);
});
