const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const queue = require('../dist/PaymentRequestsQueue.js');

function row(overrides = {}) {
  return {
    id: 1,
    requestNumber: 'PA-1',
    alert: '',
    alertTags: [],
    fain: '',
    fainValues: [],
    recipient: '',
    recipientValues: [],
    owners: '',
    portfolio: '',
    region: '',
    grantProgram: '',
    programOffice: '',
    gsModule: '',
    gms: '',
    gmo: '',
    decision: '',
    decisionBy: '',
    decisionOn: '',
    receivedDate: '2024-01-02T12:00:00Z',
    dueDate: '2024-01-05T12:00:00Z',
    ...overrides,
  };
}

function render(tab, rows) {
  return renderToStaticMarkup(React.createElement(queue.PaymentRequestsQueue, {
    rows,
    tab,
    filters: queue.QUEUE_DEFAULT_FILTERS,
    nowMs: Date.parse('2024-01-02T12:00:00Z'),
  }));
}

function rowRequestNumbers(html) {
  return [...html.matchAll(/<tr[^>]*data-selectable-row="true"[^>]*>([\s\S]*?)<\/tr>/g)]
    .map((match) => match[1].match(/<a href="\/payment-requests\/\d+">([^<]+)<\/a>/)?.[1])
    .filter(Boolean);
}

test('queue renders tabs in order, shows Due Soon only when tagged, and has no Export icon', () => {
  const withDueSoon = render('active', [
    row({ id: 1, requestNumber: 'PA-A', alertTags: ['PmtReq Due Soon'] }),
    row({ id: 2, requestNumber: 'PA-B' }),
  ]);
  const nav = withDueSoon.match(/<nav[^>]*id="pr-tabs"[\s\S]*?<\/nav>/)[0];
  const navText = nav.replace(/<[^>]*>/g, ' ');
  const labels = ['Active (2)', 'Needs Routing (0)', 'Overdue (0)', 'Due Soon (1)', 'Archive (0)'];
  let last = -1;
  for (const label of labels) {
    const at = navText.indexOf(label);
    assert.ok(at > last, `expected ${label} after the preceding tab`);
    last = at;
  }
  assert.doesNotMatch(withDueSoon, /id="pr-export"/);
  assert.match(withDueSoon, /id="pr-saved-filters"/);
  assert.match(withDueSoon, /id="pr-refresh"/);

  const withoutDueSoon = render('active', [row({ id: 3, requestNumber: 'PA-C' })]);
  assert.doesNotMatch(withoutDueSoon, /Due Soon \(0\)/);
});

test('queue defaults Active and Archive to opposite Received Date sort directions', () => {
  const active = render('active', [
    row({ id: 1, requestNumber: 'PA-OLD', receivedDate: '2024-01-01T12:00:00Z' }),
    row({ id: 2, requestNumber: 'PA-NEW', receivedDate: '2024-01-03T12:00:00Z' }),
  ]);
  assert.deepEqual(rowRequestNumbers(active), ['PA-OLD', 'PA-NEW']);

  const archive = render('archive', [
    row({ id: 3, requestNumber: 'PA-OLD', decision: 'Approved', receivedDate: '2024-01-01T12:00:00Z' }),
    row({ id: 4, requestNumber: 'PA-NEW', decision: 'Rejected', receivedDate: '2024-01-03T12:00:00Z' }),
  ]);
  assert.deepEqual(rowRequestNumbers(archive), ['PA-NEW', 'PA-OLD']);
});
