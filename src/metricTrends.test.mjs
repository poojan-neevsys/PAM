import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
// Verify the default configuration with the UEI trend setting unset.
delete process.env.PAM_METRICS_TRENDDAYS_UEI;
const { metricTrend, trendDaysFor } = require('../dist/metricTrends.js');

test('formats a decrease with a rounded negative percentage and period', () => {
  const result = metricTrend(2560, 5676, 30);
  assert.equal(result.arrow, '↓');
  assert.equal(result.text, '↓ 3,116 (−55%) vs. 30 days ago');
});

test('shows an up arrow for an increase', () => {
  const result = metricTrend(15, 10, 30);
  assert.equal(result.arrow, '↑');
  assert.equal(result.text, '↑ 5 (+50%) vs. 30 days ago');
});

test('omits the percentage when the earlier count is zero', () => {
  const result = metricTrend(3, 0, 80);
  assert.equal(result.text, '↑ 3 vs. 80 days ago');
});

test('uses the UEI default, honors its configured value, and uses 30 days for other tiles', () => {
  assert.equal(trendDaysFor('uei'), 80);
  assert.equal(trendDaysFor('uei', { PAM_METRICS_TRENDDAYS_UEI: '45' }), 45);
  assert.equal(trendDaysFor('default', { PAM_METRICS_TRENDDAYS_UEI: '45' }), 30);
});
