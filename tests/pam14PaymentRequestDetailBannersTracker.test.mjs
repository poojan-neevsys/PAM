import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { statusBanners, BANNER_OVERDUE_TEXT } from '../dist/paymentRequestAlerts.js';
import { PaymentRequestDetail } from '../dist/PaymentRequestDetail.js';
import { PAM_CSS } from '../dist/layout.js';

function renderDetail(overrides = {}) {
  const props = {
    row: {
      id: 1,
      requestNumber: 'PA-20261217-00000001',
      decision: '',
      alert: '',
      alertTags: [],
      dueDate: '',
      receivedDate: '',
    },
    grants: [],
    tab: 'info',
    emails: [],
    events: [],
    status: '',
    requestedAmount: '',
    ownerEmails: [],
    ...overrides,
  };
  return renderToStaticMarkup(createElement(PaymentRequestDetail, props));
}

test('AC1: overdue Needs Routing produces only the red overdue banner', () => {
  const banners = statusBanners(
    { status: 'Needs Routing', decision: '', dueAt: '2026-12-10T20:00:00-05:00' },
    new Date('2026-12-11T15:00:00Z'),
  );
  assert.deepEqual(banners, [{ tone: 'red', text: BANNER_OVERDUE_TEXT }]);
});

test('AC2: due-in-N banner has warning tone and a triangle icon', () => {
  const banners = statusBanners(
    { status: 'Open', decision: '', dueAt: '2026-12-16T20:00:00-05:00' },
    new Date('2026-12-14T15:00:00Z'),
  );
  const due = banners.find((banner) => banner.text.startsWith('Approval due in '));
  assert.ok(due);
  assert.equal(due.tone, 'yellow');
  const html = renderDetail({
    status: 'Open',
    row: { id: 1, requestNumber: 'PA-20261217-00000001', decision: '', alert: '', alertTags: [], dueDate: '2026-12-16T20:00:00-05:00', receivedDate: '' },
    nowMs: Date.parse('2026-12-14T15:00:00Z'),
  });
  assert.match(html, /data-icon="exclamation-triangle"/);
  assert.match(html, /Approval due in 2 business days\./);
});

test('AC3-AC4: banners use specified palettes and normal body text colour', () => {
  const html = renderDetail({
    status: 'Return of Funds',
    returnOfFundsResponse: 'Selected response',
    decisionUser: 'reviewer@example.gov',
    decisionAt: '2026-12-17T17:00:00Z',
  });
  assert.match(html, /background:#ECF3EC/);
  assert.match(html, /border-left:4px solid #005C0F/);
  assert.match(html, /color:var\(--text\)/);
  assert.match(html, /data-icon="check"/);
  assert.match(PAM_CSS, /\.tracker-completed \.tracker-circle\{background:#005C0F\}/);
  assert.match(PAM_CSS, /\.tracker-problem \.tracker-circle\{background:#FFA800\}/);
  assert.match(PAM_CSS, /\.tracker-later \.tracker-label\{color:#6B6B6B\}/);
  const warningHtml = renderDetail({
    status: 'Needs Routing',
    row: { id: 1, requestNumber: 'PA-20261217-00000001', decision: '', alert: '', alertTags: [], dueDate: '', receivedDate: '' },
  });
  assert.match(warningHtml, /background:#FFFBF4/);
  assert.match(warningHtml, /border-left:4px solid #FFA800/);
  assert.match(warningHtml, /data-icon="exclamation-triangle"/);
  const errorHtml = renderDetail({
    status: 'Open',
    row: { id: 1, requestNumber: 'PA-20261217-00000001', decision: '', alert: '', alertTags: [], dueDate: '2026-12-10T20:00:00-05:00', receivedDate: '' },
    nowMs: Date.parse('2026-12-11T15:00:00Z'),
  });
  assert.match(errorHtml, /background:#FFF5F5/);
  assert.match(errorHtml, /border-left:4px solid #DE0037/);
  assert.match(errorHtml, /data-icon="exclamation-circle"/);
});

test('AC5: Return of Funds banner contains title, note, actor, and date', () => {
  const html = renderDetail({
    status: 'Return of Funds',
    returnOfFundsResponse: 'ACF will not reopen the document number.',
    decisionUser: 'reviewer@example.gov',
    decisionAt: '2026-12-17T17:00:00Z',
  });
  assert.match(html, /<strong>Return of Funds Selected<\/strong>/);
  assert.match(html, /Note: ACF will not reopen the document number\./);
  assert.match(html, /By: reviewer@example\.gov/);
  assert.match(html, /On: 12\/17\/2026/);
});

test('AC6: tracker is a titled card with four circles and connecting lines', () => {
  const html = renderDetail({ status: 'Open' });
  assert.match(html, /<nav class="card"[^>]*aria-labelledby="pr-tracker-title"/);
  assert.match(html, /<h2 id="pr-tracker-title">Status Tracker<\/h2>/);
  assert.equal((html.match(/class="tracker-circle"/g) ?? []).length, 4);
  assert.match(PAM_CSS, /\.tracker\{display:flex;flex-wrap:nowrap/);
  assert.match(PAM_CSS, /\.tracker-step:not\(:last-child\)::before\{[^}]*background:#9B9C9B/);
});

test('AC7: completed and current tracker steps use their specified markers and styles', () => {
  const html = renderDetail({ status: 'Open' });
  assert.match(html, /tracker-completed/);
  assert.match(html, /tracker-current/);
  assert.match(html, /stroke="#ffffff"/);
  assert.match(PAM_CSS, /\.tracker-completed:not\(:last-child\)::before\{background:#005C0F\}/);
  assert.match(PAM_CSS, /\.tracker-completed \.tracker-label\{color:#005C0F\}/);
  assert.match(PAM_CSS, /\.tracker-current \.tracker-circle\{background:var\(--brand\)\}/);
  assert.match(PAM_CSS, /\.tracker-current \.tracker-label\{color:var\(--brand\);font-weight:700\}/);
});

test('AC8: problem and future tracker steps use their specified markers and styles', () => {
  const html = renderDetail({ status: 'Needs Routing' });
  assert.match(html, /tracker-problem/);
  assert.match(html, /<rect[^>]+fill="#ffffff"/);
  assert.match(PAM_CSS, /\.tracker-problem \.tracker-circle\{background:#FFA800\}/);
  assert.match(PAM_CSS, /\.tracker-problem \.tracker-label\{color:var\(--brand\);font-weight:700\}/);
  assert.match(PAM_CSS, /\.tracker-later \.tracker-label\{color:#6B6B6B\}/);
});
