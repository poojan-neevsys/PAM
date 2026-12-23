import test from 'node:test';
import assert from 'node:assert/strict';
import { alertMetricSeries, filterAlertMetricRows } from '../src/alertMetrics.ts';

test('filters rows by all selected values and searches both category fields', () => {
  const rows = [
    { date: '2026-01-01', category: 'Payments', subCategory: 'Late review', count: 2 },
    { date: '2026-01-02', category: 'Payments', subCategory: 'Missing document', count: 1 },
    { date: '2026-01-01', category: 'Closeout', subCategory: 'Late review', count: 3 },
  ];
  const result = filterAlertMetricRows(rows, {
    dateFrom: '2026-01-01',
    dateTo: '2026-01-01',
    category: 'Payments',
    subCategory: '',
    search: 'LATE',
  });
  assert.deepEqual(result.map((row) => [row.date, row.category, row.subCategory, row.count]), [
    ['2026-01-01', 'Payments', 'Late review', 2],
  ]);
});

test('builds one ordered daily series per type and sums counts for duplicate type/date rows', () => {
  const rows = [
    { date: '2026-01-02', category: 'Payments', subCategory: 'Late review', count: 3 },
    { date: '2026-01-01', category: 'Payments', subCategory: 'Late review', count: 2 },
    { date: '2026-01-01', category: 'Payments', subCategory: 'Late review', count: 4 },
    { date: '2026-01-02', category: 'Closeout', subCategory: 'Missing document', count: 1 },
  ];
  const result = alertMetricSeries(rows, ['2026-01-01', '2026-01-02']);
  assert.deepEqual(result.map((series) => ({ label: series.label, values: [...series.values] })), [
    { label: 'Late review', values: [6, 3] },
    { label: 'Missing document', values: [0, 1] },
  ]);
});
