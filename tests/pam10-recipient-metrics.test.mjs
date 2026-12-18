import test from 'node:test';
import assert from 'node:assert/strict';
import { recipientMetricsFromAggregates } from '../src/recipientMetrics.ts';

test('recipient metrics convert aggregate totals and preserve the ordered UEI status buckets', () => {
  const metrics = recipientMetricsFromAggregates({
    recipients: 3,
    grants: 7,
    businessTypes: [
      { label: 'Nonprofit', count: 2 },
      { label: '', count: 1 },
    ],
    ueiUrgency: [
      { urgency: 2, count: 1 },
      { urgency: 4, count: 1 },
    ],
  });

  assert.equal(metrics.total, 3);
  assert.equal(metrics.averageGrants, 2.33);
  assert.deepEqual(metrics.businessTypes, [
    { label: 'Nonprofit', count: 2 },
    { label: 'Not recorded', count: 1 },
  ]);
  assert.deepEqual(metrics.ueiStatuses, [
    { label: 'Expiring 120 Days', count: 0 },
    { label: 'Expiring 60 Days', count: 1 },
    { label: 'Expiring 30 Days', count: 0 },
    { label: 'Expired', count: 1 },
  ]);
});

test('recipient metrics handle an empty aggregate without division or missing status buckets', () => {
  const metrics = recipientMetricsFromAggregates({ recipients: 0, grants: 0, businessTypes: [], ueiUrgency: [] });

  assert.equal(metrics.total, 0);
  assert.equal(metrics.averageGrants, 0);
  assert.deepEqual(metrics.businessTypes, []);
  assert.deepEqual(metrics.ueiStatuses.map(({ count }) => count), [0, 0, 0, 0]);
});
