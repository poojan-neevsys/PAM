import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PaymentRequestDetail } from '../dist/PaymentRequestDetail.js';

test('AC4: the Emails table displays Sent, Waiting and Failed tags', () => {
  const emails = ['Sent', 'Waiting', 'Failed'].map((status) => ({
    key: status,
    direction: 'Sent',
    senderName: 'PAM',
    senderEmail: 'pam@example.test',
    toAddresses: 'recipient@example.test',
    ccAddresses: '',
    subject: `${status} email`,
    body: 'Message body',
    templateType: 'Payment Request Assignment',
    sentAt: '2026-01-01T12:00:00.000Z',
    status,
  }));
  const markup = renderToStaticMarkup(React.createElement(PaymentRequestDetail, {
    row: { id: 1, requestNumber: 'PA-00000001-20260101', decision: '', dueDate: '', region: '' },
    grants: [],
    tab: 'emails',
    emails,
    events: [],
    status: 'Cancelled',
    requestedAmount: '',
    ownerEmails: [],
  }));

  for (const status of ['Sent', 'Waiting', 'Failed']) {
    assert.match(markup, new RegExp(`email-status-${status.toLowerCase()}`));
    assert.match(markup, new RegExp(`>${status}<`));
  }
});
