import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HomePage } from '../dist/Home.js';

const baseProps = {
  assignedCount: 0,
  paymentRequests: [],
  allGrants: [],
  grants: [],
  filters: {
    q: '', portfolio: '', region: '', grantProgram: '', programOffice: '', gmo: '',
    budgetEnd: '', projectEnd: '', noteTag: '', alert: '',
  },
};

function renderHome(overrides = {}) {
  return renderToStaticMarkup(React.createElement(HomePage, { ...baseProps, ...overrides }));
}

test('hides My Assigned Payment Requests when the feature-group flag is false', () => {
  const html = renderHome({ showPaymentRequests: false });
  assert.equal(html.includes('My Assigned Payment Requests'), false);
});

test('shows the count, requested columns, oldest requests first, and a See All queue link', () => {
  const html = renderHome({
    showPaymentRequests: true,
    paymentRequests: [
      { id: 2, requestNumber: 'PA-00000002-20240102', alert: '', fain: 'F-2', recipient: 'Recipient 2', receivedDate: '2024-02-02', dueDate: '2024-03-02' },
      { id: 1, requestNumber: 'PA-00000001-20240101', alert: '', fain: 'F-1', recipient: 'Recipient 1', receivedDate: '2024-01-02', dueDate: '2024-02-02' },
    ],
  });

  assert.match(html, /My Assigned Payment Requests \(2\)/);
  for (const column of ['Request ID', 'Alerts', 'FAIN', 'Recipient', 'Received Date', 'Due Date']) {
    assert.ok(html.includes(column), `missing column ${column}`);
  }
  assert.ok(html.indexOf('PA-00000001-20240101') < html.indexOf('PA-00000002-20240102'));
  // AB#ST-013: the link is styled inline (centred, underlined), so attributes may follow the href.
  assert.match(html, /href="\/payment-requests"[^>]*>See All</);
});
