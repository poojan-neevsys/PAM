import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
function loadQueue() {
  for (const path of ['../dist/PaymentRequestsQueue.js', '../dist/src/PaymentRequestsQueue.js']) {
    try { return require(path); } catch (error) {
      if (error?.code !== 'MODULE_NOT_FOUND') throw error;
    }
  }
  throw new Error('Could not find the built PaymentRequestsQueue module');
}
const queue = loadQueue();

const row = (overrides = {}) => ({
  id: 'row-1', requestNumber: 'PA-000001', alert: '', alertTags: [],
  portfolio: 'Portfolio', region: 'Region', grantProgram: 'Program', programOffice: 'Office',
  recipient: 'Recipient', recipientValues: [], fain: 'FAIN-1', fainValues: [],
  receivedDate: '2024-07-15T16:05:00Z', dueDate: '2024-07-16T16:05:00Z',
  owners: 'one@example.gov, two@example.gov', gms: '', gmo: '', gsModule: '',
  decision: '', decisionBy: '', decisionOn: '',
  ...overrides,
});

function render(props) {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  return renderToStaticMarkup(React.createElement(queue.PaymentRequestsQueue, {
    rows: [row()], tab: 'active', filters: queue.QUEUE_DEFAULT_FILTERS, nowMs: 0, ...props,
  }));
}

test('AC1: tabs include each requested queue with counts and base columns use story order', () => {
  assert.deepEqual(queue.QUEUE_TABS.map(({ key, label }) => [key, label]), [
    ['active', 'Active'], ['needsRouting', 'Needs Routing'], ['overdue', 'Overdue'],
    ['dueSoon', 'Due Soon'], ['archive', 'Archive'],
  ]);
  const html = render({});
  const headers = [...html.matchAll(/<th\b[^>]*>[\s\S]*?<\/th>/g)]
    .map(([cell]) => cell.replace(/<[^>]*>/g, '').trim());
  assert.deepEqual(headers, ['Request ID', 'Alerts', 'FAIN', 'Recipient', 'Received', 'Due Date', 'Owner(s)']);
  for (const label of ['Active', 'Needs Routing', 'Overdue', 'Due Soon', 'Archive']) {
    assert.match(html, new RegExp(`${label} \\(\\d+\\)`));
  }
});

test('AC2: payment request alert badges are both shown, small, stacked, blue and red', () => {
  const html = render({ rows: [row({
    alert: 'New Recipient',
    alertTags: ['PmtReq Needs Routing', 'PmtReq Overdue', 'UEI Expired'],
  })] });
  assert.match(html, /PmtReq Needs Routing/);
  assert.match(html, /PmtReq Overdue/);
  assert.match(html, /font-size:9px/);
  assert.match(html, /background:#E7F6F8/);
  assert.match(html, /background:#F4E3DB/);
});

test('AC3: FAINs and owners are on separate lines and owners are right aligned', () => {
  const html = render({ rows: [row({
    fain: 'FAIN-1, FAIN-2', fainValues: ['FAIN-1', 'FAIN-2'],
    owners: 'one@example.gov, two@example.gov',
  })] });
  assert.match(html, /FAIN-1<\/a><\/span>[\s\S]*display:block[\s\S]*FAIN-2/);
  assert.match(html, /one@example\.gov<\/span>[\s\S]*two@example\.gov/);
  assert.match(html, /<td style="text-align:right">/);
});

test('AC4: date-time values are rendered in Eastern time with date and 12-hour time', () => {
  assert.equal(queue.formatEtDateTime('2024-07-15T16:05:00Z'), '7/15/2024 12:05 PM ET');
});
