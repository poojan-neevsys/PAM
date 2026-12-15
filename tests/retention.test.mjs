import test from 'node:test';
import assert from 'node:assert/strict';
import { isPastMinimumRetention, mustRetain, retentionCutoff } from '../src/retention.ts';

test('retains items younger than six years and allows the cutoff date to be considered for removal', () => {
  const now = new Date('2026-12-15T12:00:00.000Z');
  const cutoff = retentionCutoff(now);

  assert.equal(cutoff.toISOString(), '2020-12-15T12:00:00.000Z');
  assert.equal(mustRetain(new Date(cutoff.getTime() + 1), now), true);
  assert.equal(isPastMinimumRetention(cutoff, now), true);
  assert.equal(mustRetain(cutoff, now), false);
});

test('retains undated and invalid-date items', () => {
  const now = new Date('2026-12-15T12:00:00.000Z');

  assert.equal(mustRetain(null, now), true);
  assert.equal(mustRetain(undefined, now), true);
  assert.equal(mustRetain(new Date(Number.NaN), now), true);
  assert.equal(isPastMinimumRetention(new Date(Number.NaN), now), false);
});
