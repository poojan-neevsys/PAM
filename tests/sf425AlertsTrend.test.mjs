import test from 'node:test';
import assert from 'node:assert/strict';
import { SF425_ALERT_NAMES, sf425DelinquencyTrend, sf425TrendRange } from '../dist/sf425Alerts.js';

test('SF-425 trend range contains three consecutive monthly points and runs through today', () => {
  const now = new Date('2026-11-15T18:30:00.000Z');
  const range = sf425TrendRange(now);

  assert.equal(range.days.length, 3);
  assert.deepEqual(range.days.map((day) => day.slice(0, 7)), ['2026-09', '2026-10', '2026-11']);
  assert.equal(range.start, '2026-09-01');
  assert.equal(range.end, '2026-11-15');
});

test('SF-425 trend returns a monthly series for each alert using the latest snapshot in each month', () => {
  const months = ['2026-09-01', '2026-10-01', '2026-11-01'];
  const rows = [
    { date: '2026-09-05', subCategory: 'SF-425 Delinquent', count: 2 },
    { date: '2026-09-30', subCategory: 'SF-425 Delinquent', count: 4 },
    { date: '2026-10-02', subCategory: 'SF-425 Review', count: 3 },
    { date: '2026-10-31', subCategory: 'SF-425 Review', count: 5 },
    { date: '2026-11-10', subCategory: 'SF-425 Delinquent 14+ Days', count: 7 },
    { date: '2026-11-10', subCategory: 'Unrelated alert', count: 99 },
  ];
  const trend = sf425DelinquencyTrend(rows, months);

  assert.deepEqual(trend.map((series) => series.alert), [...SF425_ALERT_NAMES]);
  const valuesByAlert = Object.fromEntries(trend.map((series) => [series.alert, series.values]));
  assert.deepEqual(valuesByAlert['SF-425 Delinquent'], [4, 0, 0]);
  assert.deepEqual(valuesByAlert['SF-425 Review'], [0, 5, 0]);
  assert.deepEqual(valuesByAlert['SF-425 Delinquent 14+ Days'], [0, 0, 7]);
  assert.deepEqual(valuesByAlert['SF-425 Review 14+ Days'], [0, 0, 0]);
});
