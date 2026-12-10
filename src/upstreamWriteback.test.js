import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writebackWithRetry } from './upstreamWriteback.ts';

const payload = { grantId: 7, fain: 'FAIN-7', assignments: [] };

test('writebackWithRetry logs failures and succeeds on a later attempt', async () => {
  let calls = 0;
  const failures = [];
  const result = await writebackWithRetry(
    async () => {
      calls += 1;
      if (calls < 3) throw new Error(`failed-${calls}`);
    },
    payload,
    (attempt, message) => failures.push({ attempt, message })
  );

  assert.equal(result, true);
  assert.equal(calls, 3);
  assert.deepEqual(failures, [
    { attempt: 1, message: 'failed-1' },
    { attempt: 2, message: 'failed-2' },
  ]);
});

test('writebackWithRetry makes at most three retries, logs every failed attempt, and returns false', async () => {
  let calls = 0;
  const failures = [];
  const result = await writebackWithRetry(
    async () => {
      calls += 1;
      throw new Error('upstream unavailable');
    },
    payload,
    (attempt, message) => failures.push({ attempt, message })
  );

  assert.equal(result, false);
  assert.equal(calls, 4);
  assert.deepEqual(failures.map((failure) => failure.attempt), [1, 2, 3, 4]);
  assert.ok(failures.every((failure) => failure.message === 'upstream unavailable'));
});
