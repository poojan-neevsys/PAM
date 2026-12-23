import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { UserMetricsView } from '../dist/UserMetricsPage.js';
import { gridPaging } from '../dist/Pager.js';
import { readLicensesTotal } from '../dist/settings.js';

function renderView(data, props = {}) {
  return renderToStaticMarkup(createElement(UserMetricsView, {
    data,
    tab: 'activity',
    path: '/user-metrics',
    ...props,
  }));
}

function emptyData(overrides = {}) {
  return {
    range: { start: '2026-01-01', end: '2026-06-30', days: [] },
    accountBars: [],
    accounts: [],
    daily: [],
    monthly: [],
    activity: [],
    activityTotal: 0,
    logins: [],
    ...overrides,
  };
}

test('User Activity pager shows the full total and exposes the last page while rendering only supplied rows', () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({
    at: `2026-06-${String(i + 1).padStart(2, '0')}T12:00:00Z`,
    email: `user${i}@example.com`,
    activity: 'page_visit',
    detail: '/grants',
  }));
  const paging = gridPaging(new URLSearchParams({ page: '4501', size: '20' }), '/user-metrics', 90001, 20);
  const html = renderView(emptyData({ activity: rows, activityTotal: 90001 }), { activityPaging: paging });
  assert.match(html, /90[, ]?001/);
  assert.match(html, /page=4501/);
  const tbody = html.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? '';
  assert.equal((tbody.match(/<tr\b/g) ?? []).length, 20);
});

test('license setting defaults to 160 and assigned-license totals use active accounts', () => {
  assert.equal(readLicensesTotal({}), 160);
  assert.equal(readLicensesTotal({ PAM_LICENSES_TOTAL: '175' }), 175);
  const html = renderToStaticMarkup(createElement(UserMetricsView, {
    data: emptyData({
      accountBars: [
        { licenseGroup: 'GROUP_A', active: 2, inactive: 3, total: 5 },
        { licenseGroup: '(none)', active: 7, inactive: 0, total: 7 },
      ],
    }),
    tab: 'metrics',
    path: '/user-metrics',
    licenseCapacity: 4,
  }));
  assert.match(html, /Currently 2 of 4 total licenses assigned; 2 remaining/);
});
