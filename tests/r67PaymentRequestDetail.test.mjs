import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PaymentRequestDetail, financialGrantBlock } from '../dist/PaymentRequestDetail.js';

const line = (can) => ({
  documentNumber: 'DOC-1',
  obligationPeriod: 'BP-1',
  pmsStatus: 'Active',
  can,
  authorized: 100,
  charged: 40,
  disbursed: 20,
  expired: 10,
});

test('AC1: combines three financial lines into one period, status and CAN field with totals', () => {
  const block = financialGrantBlock([line('CAN-1'), line('CAN-2'), line('CAN-3')]);
  assert.deepEqual(block.budgetPeriod, ['BP-1']);
  assert.deepEqual(block.pmsStatus, ['Active']);
  assert.equal(block.can, 'CAN-1; CAN-2; CAN-3');
  assert.equal(block.authorized, '$300.00');
  assert.equal(block.charged, '$120.00');
  assert.equal(block.disbursed, '$60.00');
  assert.equal(block.expired, '$30.00');
  assert.equal(block.remaining, '$210.00');
});

const grant = (grantId, fain, recipient) => ({
  grantId,
  fain,
  recipient,
  documentNumber: `${grantId}-DOC`,
  budgetStart: '2025-01-01',
  budgetEnd: '2025-12-31',
  projectPeriodStart: '2025-01-01',
  projectPeriodEnd: '2026-12-31',
  grantProgram: 'Program',
  fundingType: 'Discretionary',
  gsModule: 'Module',
  portfolio: 'Portfolio',
  programOffice: 'Office',
  ownerEmails: [],
});

function markupFor(grants) {
  return renderToStaticMarkup(React.createElement(PaymentRequestDetail, {
    row: {
      id: 'request-1',
      requestNumber: 'PR-1',
      decision: '',
      receivedDate: '2025-01-01T00:00:00Z',
      dueDate: '2025-02-01T00:00:00Z',
      region: 'Region',
    },
    grants,
    tab: 'info',
    emails: [],
    events: [],
    status: 'Open',
    requestedAmount: '',
    ownerEmails: [],
    financialLines: [],
  }));
}

test('AC2: renders the Grant Summary fields in order and links FAIN and Recipient', () => {
  const html = markupFor([grant('grant-1', 'FAIN-1', 'Recipient-1')]);
  const labels = [
    'FAIN', 'Current Document Number', 'Current PMS Budget Period', 'Overall Project Period',
    'Grant Program', 'Grant Type', 'GMM/MGM', 'OGM Portfolio', 'ACF Program Office', 'ACF Region', 'Recipient',
  ];
  let previous = -1;
  for (const label of labels) {
    const position = html.indexOf(`<dt>${label}</dt>`);
    assert.ok(position > previous, `expected ${label} after the preceding Grant Summary field`);
    previous = position;
  }
  const links = [...html.matchAll(/<a\b[^>]*>([^<]*)<\/a>/g)].map((match) => match[1]);
  assert.ok(links.includes('FAIN-1'));
  assert.ok(links.includes('Recipient-1'));
});

test('AC3: renders one Financial Summary block headed by each grant FAIN', () => {
  const html = markupFor([
    grant('grant-1', 'FAIN-1', 'Recipient-1'),
    grant('grant-2', 'FAIN-2', 'Recipient-2'),
  ]);
  assert.equal((html.match(/<h3>FAIN-1<\/h3>/g) ?? []).length, 1);
  assert.equal((html.match(/<h3>FAIN-2<\/h3>/g) ?? []).length, 1);
});
