import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PaymentRequestDetail, requestActions } from '../dist/PaymentRequestDetail.js';
import { requestActionAllowed } from '../dist/mpaDecision/actions.js';

const requestId = 'PA-00000110-20261215';

function renderDetail() {
  const row = new Proxy(
    { id: 1, requestNumber: requestId, decision: '', dueDate: '2099-01-01T00:00:00Z', receivedDate: '' },
    {
      get(target, key) {
        if (key in target) return target[key];
        if (String(key).toLowerCase().includes('alert')) return [];
        return '';
      },
    }
  );
  return renderToStaticMarkup(
    createElement(PaymentRequestDetail, {
      row,
      grants: [],
      tab: 'info',
      emails: [],
      events: [],
      status: 'Open',
      requestedAmount: '100',
      ownerEmails: [],
      requestReason: '',
      nowMs: Date.parse('2026-01-01T00:00:00Z'),
    })
  );
}

test('detail title is the request ID and sections render in the required order', () => {
  const html = renderDetail();
  assert.match(html, new RegExp(`<h1>${requestId}</h1>`));
  assert.doesNotMatch(html, /<h1>Payment Request/);
  const tabs = html.indexOf('aria-label="Payment request sections"');
  const actions = html.indexOf('id="pr-actions"');
  const banners = html.indexOf('id="pr-banners"');
  const columns = html.indexOf('class="pr-layout"');
  assert.ok(tabs >= 0 && actions > tabs && banners > actions && columns > banners);
});

test('empty request reason offers the required actions without Confirm Return of Funds', () => {
  assert.deepEqual(
    requestActions({
      status: 'In Review',
      decision: '',
      requestReason: '',
      dueAt: '2099-01-01T00:00:00Z',
      nowMs: Date.parse('2026-01-01T00:00:00Z'),
    }),
    ['Approve', 'Reject', 'Update Routing', 'Update Request', 'Cancel']
  );
});

test('server refuses Approve and Reject for Needs Routing requests', () => {
  const facts = {
    status: 'Needs Routing',
    decision: '',
    requestReason: 'New Payment',
    requestedAmount: '100',
    dueAt: '2099-01-01T00:00:00Z',
    nowMs: Date.parse('2026-01-01T00:00:00Z'),
  };
  assert.equal(requestActionAllowed('Approve', facts), false);
  assert.equal(requestActionAllowed('Reject', facts), false);
});

test('server refuses Approve and Reject for Return of Funds reason', () => {
  const facts = {
    status: 'Open',
    decision: '',
    requestReason: 'Return of Funds',
    requestedAmount: '100',
    dueAt: '2099-01-01T00:00:00Z',
    nowMs: Date.parse('2026-01-01T00:00:00Z'),
  };
  assert.equal(requestActionAllowed('Approve', facts), false);
  assert.equal(requestActionAllowed('Reject', facts), false);
});

test('open Return of Funds request allows confirmation, and overdue Needs Routing request allows cancellation', () => {
  const base = {
    status: 'Open',
    decision: '',
    requestReason: 'Return of Funds',
    requestedAmount: '100',
    dueAt: '2099-01-01T00:00:00Z',
    nowMs: Date.parse('2026-01-01T00:00:00Z'),
  };
  assert.equal(requestActionAllowed('Confirm Return of Funds', base), true);
  assert.equal(
    requestActionAllowed('Cancel', { ...base, status: 'Needs Routing', dueAt: '2025-01-01T00:00:00Z' }),
    true
  );
});
