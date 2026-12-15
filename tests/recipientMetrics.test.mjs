import test from 'node:test';
import assert from 'node:assert/strict';
import { recipientMetrics } from '../src/recipientMetrics.ts';

function recipient(name, grants) {
  return {
    name,
    activeGrants: grants.length,
    people: {},
    grants: grants.map((id) => ({ id })),
  };
}

test('recipientMetrics calculates recipient totals, average, and breakdowns', () => {
  const recipients = [
    recipient('Alpha', [1, 2]),
    recipient('Beta', [3]),
  ];
  const alerts = new Map([
    [1, ['UEI Exp 120 Days']],
    [2, ['UEI Expired']],
    [3, ['UEI Exp 30 Days']],
  ]);
  const businessTypes = new Map([
    [1, 'Small Business'],
    [2, 'Other'],
    [3, ''],
  ]);

  const result = recipientMetrics(recipients, alerts, businessTypes);

  assert.equal(result.total, 2);
  assert.equal(result.averageGrants, 1.5);
  assert.deepEqual(result.businessTypes, [
    { label: 'Not recorded', count: 1 },
    { label: 'Small Business', count: 1 },
  ]);
  assert.deepEqual(result.ueiStatuses, [
    { label: 'Expiring 120 Days', count: 0 },
    { label: 'Expiring 60 Days', count: 0 },
    { label: 'Expiring 30 Days', count: 1 },
    { label: 'Expired', count: 1 },
  ]);
});

test('recipientMetrics returns zero totals and all UEI categories for an empty list', () => {
  const result = recipientMetrics([], new Map(), new Map());

  assert.equal(result.total, 0);
  assert.equal(result.averageGrants, 0);
  assert.deepEqual(result.businessTypes, []);
  assert.deepEqual(result.ueiStatuses, [
    { label: 'Expiring 120 Days', count: 0 },
    { label: 'Expiring 60 Days', count: 0 },
    { label: 'Expiring 30 Days', count: 0 },
    { label: 'Expired', count: 0 },
  ]);
});
