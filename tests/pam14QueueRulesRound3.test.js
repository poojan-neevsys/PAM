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

function indexIn(html, needles) {
  const indexes = needles.map((needle) => html.indexOf(needle));
  assert.ok(indexes.every((index) => index >= 0), `expected filter controls: ${needles.join(', ')}`);
  for (let i = 1; i < indexes.length; i++) assert.ok(indexes[i] > indexes[i - 1]);
}

test('non-Archive and Archive filters use the required equal-column row layouts', () => {
  const active = render('active', [row()]);
  assert.match(active, /grid-template-columns:repeat\(5, minmax\(0, 1fr\)\) minmax\(128px, max-content\)/);
  indexIn(active, ['id="pq-keyword"', 'id="pq-portfolio"', 'id="pq-region"', 'id="pq-grantProgram"', 'id="pq-programOffice"', 'id="pr-saved-filters"', 'id="pr-refresh"']);
  indexIn(active, ['id="pq-recipient"', 'id="pq-gsModule"', 'id="pq-gms"', 'id="pq-gmo"', 'id="pq-alert"']);

  const archive = render('archive', [row({ decision: 'Approved' })]);
  assert.match(archive, /grid-template-columns:repeat\(7, minmax\(0, 1fr\)\) minmax\(128px, max-content\)/);
  assert.match(archive, /grid-template-columns:repeat\(6, minmax\(0, 1fr\)\)/);
  indexIn(archive, ['id="pq-keyword"', 'id="pq-portfolio"', 'id="pq-region"', 'id="pq-grantProgram"', 'id="pq-programOffice"', 'id="pq-recipient"', 'id="pq-gsModule"', 'id="pr-saved-filters"', 'id="pr-refresh"']);
});

test('Archive Decision On renders a two-ended date range with the empty Any - Any label', () => {
  const html = render('archive', [row({ decision: 'Approved' })]);
  assert.match(html, /Any - Any/);
  assert.match(html, /type="date" name="decisionOnFrom"/);
  assert.match(html, /type="date" name="decisionOnTo"/);
});

test('empty FAIN stays blank and an Owner(s) cell without owners shows a hyphen', () => {
  const html = render('active', [row()]);
  const rowHtml = html.match(/<tr[^>]*data-selectable-row="true"[^>]*>([\s\S]*?)<\/tr>/)?.[1];
  assert.ok(rowHtml);
  const cells = [...rowHtml.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((match) => match[1]);
  assert.equal(cells[2], '');
  assert.match(cells[6], />-</);
});
