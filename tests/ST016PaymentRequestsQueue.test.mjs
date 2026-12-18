import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const loadQueueModule = () => require('../dist/PaymentRequestsQueue.js');

// The real GridFilterSelect renders each filter as <select name="...">.
const filterSelect = (name) => new RegExp(`<select[^>]*name="${name}"`);

const emptyFilters = {
  portfolio: [], region: [], grantProgram: [], programOffice: [], recipient: [], gsModule: [],
  gms: [], gmo: [], alert: [], decision: [], decisionBy: [], decisionOn: [], keyword: [],
};

function row(id, decision = '') {
  return {
    id,
    requestNumber: id,
    alert: '',
    alertTags: [],
    fain: '',
    fainValues: [],
    recipient: '',
    recipientValues: [],
    receivedDate: '',
    dueDate: '',
    owners: '',
    portfolio: '',
    region: '',
    grantProgram: '',
    programOffice: '',
    gsModule: '',
    gms: '',
    gmo: '',
    decision,
    decisionBy: decision ? 'Reviewer' : '',
    decisionOn: decision ? '2026-01-01' : '',
  };
}

function render(tab, rows) {
  const { PaymentRequestsQueue } = loadQueueModule();
  return renderToStaticMarkup(React.createElement(PaymentRequestsQueue, {
    rows,
    tab,
    filters: emptyFilters,
    nowMs: 0,
  }));
}

test('queue tabs render their appropriate filters and Archive decision columns', () => {
  const rows = [row('active'), row('archived', 'Approved')];
  const active = render('active', rows);
  const archive = render('archive', rows);

  assert.match(active, filterSelect('recipient'));
  assert.match(active, filterSelect('gsModule'));
  assert.doesNotMatch(active, filterSelect('decision'));
  assert.doesNotMatch(active, /<th[^>]*>Decision(?:<|\s)/);

  for (const filter of ['recipient', 'gsModule', 'decision', 'decisionBy', 'decisionOn']) {
    assert.match(archive, filterSelect(filter));
  }
  for (const column of ['Decision', 'Decision By', 'Decision On']) {
    // The sort arrow's leading space now sits inside its span ("Decision<span> ↕</span>"), so the space is optional.
    assert.match(archive, new RegExp(`>${column} ?<span`), `Archive should render the ${column} column`);
  }
});
