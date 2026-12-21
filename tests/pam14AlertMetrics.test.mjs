import test from 'node:test';
import assert from 'node:assert/strict';
import { alertCategories, alertSubCategory } from '../dist/alertCatalogue.js';
import { alertMetricSeries } from '../dist/alertMetrics.js';
import { MPA_METRIC_STATUS, MPA_METRIC_STATUSES } from '../dist/alertMetricsSnapshot.js';

test('alert categories use the Appian application and grant groups', () => {
  assert.deepEqual(alertCategories('NCC Open'), [
    'Application Alerts - NCC',
    'Grants - Application Alerts',
  ]);
  assert.deepEqual(alertCategories('PAA Open'), [
    'Application Alerts - PAA',
    'Grants - Application Alerts',
  ]);
  assert.deepEqual(alertCategories('No GMO'), ['Grants - Assignment Alerts']);
  assert.deepEqual(alertCategories('Carryover Available'), ['Grants - Carryover Alerts']);
});

test('grant-level NCC and PAA rows are not added a second time to alert trends', () => {
  const rows = [
    { date: '2026-01-01', category: 'Application Alerts - NCC', subCategory: 'NCC Open', count: 4 },
    { date: '2026-01-01', category: 'Grants - Application Alerts', subCategory: 'NCC Open', count: 2 },
  ];
  assert.deepEqual(alertMetricSeries(rows, ['2026-01-01']), [
    { label: 'NCC Open', values: [4] },
  ]);
});

test('alert metric sub-categories use display names', () => {
  assert.equal(alertSubCategory('Full Draw 120 Days'), 'Full Drawdown in 120 Days');
  assert.equal(alertSubCategory('UEI Exp 30 Days'), 'UEI Expiring in 30 Days');
  assert.equal(alertSubCategory('No GMO'), 'No GMO');
});

test('payment-request metric statuses include the displayed status cases', () => {
  for (const status of ['Approved', 'Cancelled', 'In Progress']) {
    assert.ok(MPA_METRIC_STATUSES.includes(status));
  }
  assert.ok(MPA_METRIC_STATUSES.includes('Due in 1 Day'));
  assert.equal(MPA_METRIC_STATUS, 'STATUS');
});
