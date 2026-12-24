import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { POST_AWARD_CARDS } from '../dist/DashboardMetricsPage.js';
import { UserMetricsView } from '../dist/UserMetricsPage.js';

test('Post-Award carryover and closeout cards have the required labels', () => {
  const carryover = POST_AWARD_CARDS.find((card) => card.title === 'Avg # Active Grants with Carryover Alerts');
  const closeout = POST_AWARD_CARDS.find((card) => card.title === 'Avg # Active Grants with Closeout Alerts');

  assert.ok(carryover);
  assert.equal(carryover.subtitle, 'Discretionary Grants not closed and not last budget period with remaining funds');
  assert.equal(carryover.lines.length, 1);
  assert.ok(closeout);
  assert.equal(closeout.subtitle, 'Relative to end date in days (Ready: < 90, Period: 90-365, Past Due: > 365)');
});

test('User Metrics cards show license, account-status, and monthly login metrics', () => {
  const accountBars = [
    { licenseGroup: 'OGM', active: 2, inactive: 1, total: 3 },
    { licenseGroup: 'OGM Tech', active: 1, inactive: 0, total: 1 },
    { licenseGroup: 'PO-ANA', active: 1, inactive: 1, total: 2 },
    { licenseGroup: 'PO-FYSB', active: 1, inactive: 0, total: 1 },
    { licenseGroup: 'PO-OTIP', active: 0, inactive: 1, total: 1 },
    { licenseGroup: 'PO-THV', active: 1, inactive: 0, total: 1 },
  ];
  const data = {
    range: { start: '2026-01-01', end: '2026-02-28', days: [] },
    accountBars,
    accounts: [],
    daily: [],
    monthly: [
      { month: '2026-01', logins: 12, users: 5, interactions: 0, pageVisits: 0, recordVisits: 0 },
      { month: '2026-02', logins: 16, users: 7, interactions: 0, pageVisits: 0, recordVisits: 0 },
    ],
    activity: [],
    logins: [],
  };
  const html = renderToStaticMarkup(
    React.createElement(UserMetricsView, {
      data,
      tab: 'metrics',
      path: '/user-metrics',
      licenseCapacity: 160,
    })
  );

  for (const text of [
    'User License Distribution',
    'By assigned licence group (Currently 6 of 160 total licenses assigned; 154 remaining)',
    '# Licenses Assigned per Group',
    'OGM',
    'OGM Tech',
    'PO-ANA',
    'PO-FYSB',
    'PO-OTIP',
    'PO-THV',
    'User Account Status',
    'By assigned licence group, Active vs. Inactive Users',
    'Active User Account',
    'Inactive User Account',
    'User Logins per Month',
    'Summary of login counts to PAM',
    'Distinct User Logins per Month',
    'Summary of login counts to PAM by distinct users',
    '2026-01',
    '2026-02',
  ]) {
    assert.ok(html.includes(text), `expected rendered cards to include ${text}`);
  }
  assert.ok(html.includes('fill="#00A3A3"'));
  assert.ok(html.includes('fill="#F5C518"'));
});
