import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { readFileSync } = require('node:fs');

function loadQueueModule() {
  const filename = new URL('../src/PaymentRequestsQueue.tsx', import.meta.url);
  const source = readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;

  const pager = {
    Pager: () => null,
    NoItemsMessage: () => React.createElement('span', null, 'No items available'),
    defaultPageSize: () => 10,
    pageWindow: (total) => ({ start: 0, end: total }),
    formatCount: String,
  };
  const controls = {
    GridFilterSelect: ({ name, label }) => React.createElement('span', { 'data-filter': name }, label),
    FilterSearchBox: () => React.createElement('input', { 'aria-label': 'Search' }),
    FilterIconButtons: () => null,
  };
  const module = { exports: {} };
  const localRequire = (name) => {
    if (name === 'react/jsx-runtime') return require(name);
    if (name === './Pager') return pager;
    if (name === './gridControls') return controls;
    throw new Error(`Unexpected runtime import: ${name}`);
  };
  new Function('require', 'module', 'exports', output)(localRequire, module, module.exports);
  return module.exports;
}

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

  assert.match(active, /data-filter="recipient"/);
  assert.match(active, /data-filter="gsModule"/);
  assert.doesNotMatch(active, /data-filter="decision"/);
  assert.doesNotMatch(active, /<th[^>]*>Decision(?:<|\s)/);

  for (const filter of ['recipient', 'gsModule', 'decision', 'decisionBy', 'decisionOn']) {
    assert.match(archive, new RegExp(`data-filter="${filter}"`));
  }
  for (const column of ['Decision', 'Decision By', 'Decision On']) {
    // The sort arrow's leading space now sits inside its span ("Decision<span> ↕</span>"), so the space is optional.
    assert.match(archive, new RegExp(`>${column} ?<span`), `Archive should render the ${column} column`);
  }
});
