import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PaymentRequestDetail } from '../dist/PaymentRequestDetail.js';
import { PAM_CSS } from '../dist/layout.js';

function detail(overrides = {}) {
  return createElement(PaymentRequestDetail, {
    row: { id: '1', requestNumber: 'PR-1', decision: '', dueDate: '', receivedDate: '' },
    grants: [],
    tab: 'info',
    emails: [],
    events: [],
    status: 'Needs Routing',
    requestedAmount: '',
    ownerEmails: [],
    ...overrides,
  });
}

test('banner includes its icon and uses normal dark text in a compact flex row', () => {
  const html = renderToStaticMarkup(detail({
    status: 'Return of Funds',
    row: { id: '1', requestNumber: 'PR-1', decision: 'Return of Funds', dueDate: '', receivedDate: '' },
  }));
  assert.match(html, /role="status"/);
  assert.match(html, /data-icon="check"/);
  assert.match(html, /color:var\(--text\)/);
  assert.match(html, /display:flex/);
});

test('tracker connector lines are green through completed steps and grey for later steps', () => {
  assert.match(PAM_CSS, /\.tracker-step:not\(:last-child\)::before\{[^}]*background:#9B9C9B/);
  assert.match(PAM_CSS, /\.tracker-step\.tracker-completed:not\(:last-child\)::before\{background:#005C0F\}/);
});

test('long original-email values and body remain within a wrapping email card', () => {
  const longAddress = `${'a'.repeat(120)}@example.gov`;
  const longBody = 'request '.repeat(100);
  const html = renderToStaticMarkup(detail({
    originalEmail: {
      senderName: '',
      senderEmail: longAddress,
      sentAt: '2026-12-15T17:37:00Z',
      toAddresses: longAddress,
      ccAddresses: '',
      subject: 'Payment request',
      body: longBody,
    },
  }));
  assert.match(html, /aria-labelledby="pr-original"[^>]*overflow-wrap:anywhere/);
  assert.ok(html.includes(longAddress));
  assert.ok(html.includes(longBody));
});
