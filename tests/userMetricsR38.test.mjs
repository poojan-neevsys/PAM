import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { UserMetricsView } from '../dist/UserMetricsPage.js';

function data(overrides = {}) {
  return {
    range: { start: '2024-01-01', end: '2024-01-31', days: [] },
    accountBars: [],
    accounts: [{ username: 'account@example.test', status: 'active', portfolioGroups: [], roleGroups: [], allGroups: [] }],
    daily: [],
    monthly: [],
    activity: [],
    logins: [],
    loginActivity: [],
    ...overrides,
  };
}

test('User Metrics uses grouped last-login and login-username results when provided', () => {
  const accountsHtml = renderToStaticMarkup(createElement(UserMetricsView, {
    data: data({ lastLogins: new Map([['account@example.test', '2024-01-02T15:04:00.000Z']]) }),
    tab: 'accounts',
    path: '/user-metrics',
  }));
  assert.match(accountsHtml, /2024/);

  const loginsHtml = renderToStaticMarkup(createElement(UserMetricsView, {
    data: data({ loginUsernames: ['grouped-choice@example.test'] }),
    tab: 'logins',
    path: '/user-metrics',
  }));
  assert.match(loginsHtml, /value="grouped-choice@example\.test"/);
});
