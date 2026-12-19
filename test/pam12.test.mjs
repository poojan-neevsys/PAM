import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement, isValidElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { REPORT_MENU_ITEMS } from '../dist/layout.js';
import { ReportsLandingPage } from '../dist/ReportsPage.js';
import { CarryoverAlertsReport } from '../dist/CarryoverAlertsReport.js';
import { formatUsd } from '../dist/financialSummary.js';
import { sf425ReviewTrend, sf425TrendRange } from '../dist/sf425Alerts.js';

test('SF-425 review trend covers 30 days and sums only review alerts by day', () => {
  const range = sf425TrendRange(new Date('2025-01-30T18:00:00Z'));
  assert.equal(range.days.length, 30);
  assert.equal(range.start, '2025-01-01');
  assert.equal(range.end, '2025-01-30');

  const series = sf425ReviewTrend([
    { date: '2025-01-01', subCategory: 'SF-425 Review', count: 2 },
    { date: '2025-01-01', subCategory: 'SF-425 Review 14+ Days', count: 3 },
    { date: '2025-01-02', subCategory: 'Other alert', count: 8 },
    { date: '2024-12-31', subCategory: 'SF-425 Review', count: 9 },
  ], range.days);
  assert.equal(series.length, 1);
  assert.equal(series[0].values.length, 30);
  assert.equal(series[0].values[0], 5);
  assert.equal(series[0].values[1], 0);
});

test('carryover report renders the remaining total across the supplied filtered rows', () => {
  const row = (grantId, remaining) => ({
    grantId,
    portfolio: '',
    region: '',
    grantProgram: '',
    programOffice: '',
    recipient: '',
    gsModule: '',
    people: { GMS: [], GMO: [], PO: [], PAO: [] },
    projectPeriodStart: '',
    projectPeriodEnd: '',
    daysUntilEnd: null,
    remaining,
    fain: '',
    status: '',
  });
  const element = CarryoverAlertsReport({
    rows: [row(1, 100), row(2, 25)],
    tile: { today: 0, earlier: 0 },
    paging: { win: { start: 0, end: 0 } },
    controls: {},
  });

  const text = [];
  const visit = (node) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (node === null || node === undefined || typeof node === 'boolean') return;
    if (typeof node === 'string' || typeof node === 'number') {
      text.push(String(node));
      return;
    }
    if (isValidElement(node)) visit(node.props.children);
  };
  visit(element);
  assert.ok(text.includes('Total Remaining Amount'));
  assert.ok(text.includes(formatUsd(125)));
});

test('Reports landing page links every menu report and shows its description without running reports', () => {
  const markup = renderToStaticMarkup(createElement(ReportsLandingPage, { items: REPORT_MENU_ITEMS }));
  assert.ok(REPORT_MENU_ITEMS.length > 0);
  for (const item of REPORT_MENU_ITEMS) {
    assert.ok(item.href, `${item.label} should have a report link`);
    assert.ok(item.description, `${item.label} should have a description`);
    assert.ok(markup.includes(`href=\"${item.href}\"`), `${item.label} link should be rendered`);
    assert.ok(markup.includes(item.description), `${item.label} description should be rendered`);
  }
});
