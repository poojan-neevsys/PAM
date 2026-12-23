import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FinancialSummary } from '../dist/FinancialSummaryView.js';
import { financialSummaryRows } from '../dist/financialSummary.js';
import { GrantStore } from '../dist/stores/grants.js';

function renderSummary(lines = [], filter = 'active') {
  return renderToStaticMarkup(React.createElement(FinancialSummary, {
    lines,
    filter,
    hrefFor: (value) => `?fin=${value}`,
  }));
}

function financialLine(overrides = {}) {
  return {
    documentNumber: 'DOC-1',
    documentStatus: 'OPEN',
    alerts: [],
    fy: '2025',
    can: 'CAN-1',
    obligationStart: '2024-07-01',
    obligationEnd: '2026-08-31',
    authorized: 100,
    charged: 20,
    disbursed: 30,
    expired: null,
    grants: [],
    ...overrides,
  };
}

test('financial summary tabs use uppercase labels and selected/unselected visual states', () => {
  const html = renderSummary();
  const links = [...html.matchAll(/<a\b([^>]*)>(.*?)<\/a>/g)];
  assert.equal(links.length, 2);
  assert.equal(links[0][2], 'ACTIVE');
  assert.equal(links[1][2], 'ALL');
  const selectedStyle = links[0][1].match(/\bstyle="([^"]*)"/)?.[1] ?? '';
  const unselectedStyle = links[1][1].match(/\bstyle="([^"]*)"/)?.[1] ?? '';
  assert.match(selectedStyle, /background:#1f3864/);
  assert.match(selectedStyle, /color:#ffffff/);
  assert.match(unselectedStyle, /background:transparent/);
  assert.match(unselectedStyle, /color:#1f3864/);
  assert.match(unselectedStyle, /border:1px solid transparent/);
});

test('financial summary indicates descending document number sort and requests that database order', () => {
  const html = renderSummary([financialLine()]);
  assert.match(html, /<th[^>]*aria-sort="descending"/);
  assert.match(html, /Document Number\s*<span[^>]*aria-hidden="true">↓<\/span>/);

  const statements = [];
  const db = {
    prepare(sql) {
      statements.push(sql);
      return { all: () => [] };
    },
  };
  const store = Object.assign(Object.create(GrantStore.prototype), { db, activeAlertRows: () => [] });
  store.listFinancialLines(1);
  assert.match(statements[0], /ORDER BY document_number DESC, id/);
});

test('obligation period formats stored ISO dates as M/D/YYYY with the requested separator', () => {
  const [row] = financialSummaryRows([financialLine()], 'all');
  assert.equal(row.obligationPeriod, '7/1/2024 - 8/31/2026');
});

test('financial summary footer shows a bold item count aligned to the right', () => {
  const html = renderSummary([financialLine()]);
  assert.match(html, /<strong>1<\/strong> items/);
  assert.match(html, /<p style="text-align:right">/);
});

test('empty financial summary shows the specified empty text', () => {
  assert.match(renderSummary(), /No items available/);
});
