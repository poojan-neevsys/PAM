import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { SendEmail, templateBodyHtml } from '../dist/SendEmail.js';
import { Sf425Store } from '../dist/stores/sf425.js';

test('SF-425 template body renders the requested paragraphs, PMS link, and bordered four-column table', () => {
  const html = templateBodyHtml(
    'Hello,\n\nThis is a courtesy message to inform you that your Federal Financial Report (FFR) SF-425 for grant 01CH011663 is overdue.\n\nPlease submit your financial report as soon as possible through Payment Management Services (PMS) to resolve compliance issues.\n\nThe following FFR SF-425 submission(s) is/are overdue:\n\n###FFRItems###\n\nIf you have any questions, please contact your Grants Management Team.\n\nThank you,',
    {
      ffrItems: [{ awardNumber: '01CH01166304', reportingPeriod: '8/31/2026', reportingFrequency: 'SEMI-ANNUAL', dueDate: '9/30/2026' }],
    },
  );
  assert.match(html, /<p>Hello,<\/p>/);
  assert.match(html, /courtesy message[\s\S]*overdue/);
  assert.match(html, /<a href="https:\/\/pmsapp\.psc\.gov\/pms\/app\/login">Payment Management Services \(PMS\)<\/a>/);
  assert.match(html, /<p>The following FFR SF-425 submission\(s\) is\/are overdue:<\/p>/);
  assert.match(html, /<table border="1"/);
  for (const heading of ['Award Number', 'Reporting Period', 'Reporting Frequency', 'Report Due Date']) {
    assert.ok(html.includes(`<th>${heading}</th>`));
  }
  assert.match(html, /<td>01CH01166304<\/td>/);
  assert.match(html, /<p>If you have any questions[\s\S]*Thank you,/);
});

test('SF-425 email items include alert rows and sort by document number, reporting period, and due date', () => {
  const rows = [
    { documentNumber: 'B-01', reportingPeriod: '2026-08-31', reportingFrequency: 'FINAL', dueDate: '2026-09-30', submitted: 0, submitDate: '', agencyReviewDate: '', status: '' },
    { documentNumber: 'A-01', reportingPeriod: '2026-08-31', reportingFrequency: 'FINAL', dueDate: '2026-11-29', submitted: 1, submitDate: '', agencyReviewDate: '', status: 'Submitted' },
    { documentNumber: 'A-01', reportingPeriod: '2026-08-31', reportingFrequency: 'SEMI-ANNUAL', dueDate: '2026-09-30', submitted: 0, submitDate: '', agencyReviewDate: '', status: '' },
    { documentNumber: 'A-01', reportingPeriod: '2026-06-29', reportingFrequency: 'FINAL', dueDate: '2026-09-27', submitted: 0, submitDate: '', agencyReviewDate: '', status: '' },
    { documentNumber: 'Z-01', reportingPeriod: '2027-08-31', reportingFrequency: 'FINAL', dueDate: '2027-11-29', submitted: 0, submitDate: '', agencyReviewDate: '', status: '' },
  ];
  const store = Object.create(Sf425Store.prototype);
  store.db = { prepare: () => ({ all: () => rows }) };
  const items = store.listOverdueFfrReports(1, '2026-12-22');
  assert.deepEqual(items.map((r) => [r.awardNumber, r.reportingPeriod, r.reportingFrequency, r.dueDate]), [
    ['A-01', '6/29/2026', 'FINAL', '9/27/2026'],
    ['A-01', '8/31/2026', 'SEMI-ANNUAL', '9/30/2026'],
    ['A-01', '8/31/2026', 'FINAL', '11/29/2026'],
    ['B-01', '8/31/2026', 'FINAL', '9/30/2026'],
  ]);
});

test('Send Email footer presents outlined CANCEL left and navy SEND right under a grey rule', () => {
  const html = renderToStaticMarkup(createElement(SendEmail, {
    sender: { name: 'Sender Name', email: 'sender@example.org' },
    recordQuery: { key: 'grant', value: '1' },
    recordLabel: 'Grant',
    recipientContacts: [],
    grantorContacts: [],
    templates: [],
    template: 'custom',
    to: 'recipient@example.org',
    cc: 'sender@example.org',
    subject: 'Subject',
    body: 'Message body\nSender Name\nsender@example.org',
    bcc: 'shared@example.org',
    testMode: false,
  }));
  assert.match(html, /<footer[^>]*style="[^"]*justify-content:space-between[^"]*border-top:1px solid #9B9C9B/);
  assert.match(html, /<a[^>]*id="email-cancel"[^>]*>CANCEL<\/a>/);
  assert.match(html, /<button[^>]*id="email-send"[^>]*>SEND<\/button>/);
});
