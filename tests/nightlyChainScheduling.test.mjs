import test from 'node:test';
import assert from 'node:assert/strict';
import { NIGHTLY_CHAIN_STEPS, runNightlyChain, scheduledInstants } from '../dist/nightlyChain.js';

test('usage capture and alert metrics are scheduled at their required Eastern times', () => {
  const start = new Date('2025-01-15T04:00:00.000Z'); // 11:00 PM ET on January 14
  const dueTimes = scheduledInstants(NIGHTLY_CHAIN_STEPS, start);
  const usageIndex = NIGHTLY_CHAIN_STEPS.findIndex((step) => step.code === 'USAGE_CAPTURE');
  const metricsIndex = NIGHTLY_CHAIN_STEPS.findIndex((step) => step.code === 'USAGE_AND_ALERT_METRICS');

  assert.equal(NIGHTLY_CHAIN_STEPS[usageIndex].scheduledAt, '05:30');
  assert.equal(NIGHTLY_CHAIN_STEPS[metricsIndex].scheduledAt, '06:15');
  assert.equal(dueTimes[usageIndex].toISOString(), '2025-01-15T10:30:00.000Z');
  assert.equal(dueTimes[metricsIndex].toISOString(), '2025-01-15T11:15:00.000Z');
});

test('after a failure, the chain runs independent steps and skips dependent steps', async () => {
  const ran = [];
  const waitedUntil = [];
  const steps = [
    { code: 'FAILED', name: 'Failed step', scheduledAt: '05:00', run: () => { throw new Error('failure'); } },
    { code: 'SKIPPED', name: 'Dependent step', scheduledAt: '05:30', run: () => { ran.push('SKIPPED'); return {}; } },
    { code: 'INDEPENDENT', name: 'Independent step', scheduledAt: '06:15', independent: true, run: () => { ran.push('INDEPENDENT'); return {}; } },
  ];
  const clock = () => new Date('2025-01-15T09:00:00.000Z');

  const result = await runNightlyChain(':memory:', steps, clock, {
    waitUntil: async (dueAt) => { waitedUntil.push(dueAt.toISOString()); },
  });

  assert.deepEqual(ran, ['INDEPENDENT']);
  assert.deepEqual(waitedUntil, ['2025-01-15T10:00:00.000Z', '2025-01-15T11:15:00.000Z']);
  assert.deepEqual(result, { completed: ['INDEPENDENT'], failedJob: 'FAILED' });
});
