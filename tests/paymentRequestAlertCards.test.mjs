import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PaymentRequestAlertCards } from '../dist/PaymentRequestDetail.js';

test('renders each payment request alert name with its Request ID detail link', () => {
  const html = renderToStaticMarkup(createElement(PaymentRequestAlertCards, {
    items: [
      { alert: 'PmtReq Pending', requestId: 'PA-00000001-20261201', href: '/payment-requests/1' },
      { alert: 'PmtReq Due Soon', requestId: 'PA-00000002-20261202', href: '/payment-requests/2' },
      { alert: 'PmtReq Overdue', requestId: 'PA-00000003-20261203', href: '/payment-requests/3' },
    ],
  }));

  assert.match(html, /Payment Request Pending/);
  assert.match(html, /Payment Request Due Soon/);
  assert.match(html, /Payment Request Overdue/);
  assert.match(html, /href="\/payment-requests\/1">PA-00000001-20261201<\/a>/);
  assert.match(html, /href="\/payment-requests\/2">PA-00000002-20261202<\/a>/);
  assert.match(html, /href="\/payment-requests\/3">PA-00000003-20261203<\/a>/);
});

test('renders no cards when the grant has no qualifying payment requests', () => {
  assert.equal(
    renderToStaticMarkup(createElement(PaymentRequestAlertCards, { items: [] })),
    ''
  );
});
