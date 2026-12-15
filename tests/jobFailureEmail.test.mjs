import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runNightlyChain } from '../dist/nightlyChain.js';
import { buildJobFailureEmail } from '../dist/jobFailureEmail.js';

test('failed scheduled job reports its name, time, and thrown error to the notifier', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'job-failure-email-'));
  try {
    const failedAt = new Date('2026-12-15T12:34:56.000Z');
    let notification;
    const result = await runNightlyChain(
      join(directory, 'jobs.sqlite'),
      [{ code: 'EXAMPLE', name: 'Example process', scheduledAt: '00:00', run: async () => { throw 'disk unavailable'; } }],
      () => new Date(failedAt),
      { notifyFailure: async (failure) => { notification = failure; } }
    );

    assert.equal(result.failedJob, 'EXAMPLE');
    assert.equal(notification.name, 'Example process');
    assert.equal(notification.failedAt.toISOString(), failedAt.toISOString());
    assert.equal(notification.error, 'disk unavailable');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('failure email includes process name, time, and error in its text body', () => {
  const email = buildJobFailureEmail(
    { code: 'EXAMPLE', name: 'Example process', failedAt: new Date('2026-12-15T12:34:56.000Z'), error: 'disk unavailable' },
    ['alerts@example.com'],
    'no-reply@example.com'
  );

  assert.match(email.text, /Process: Example process/);
  assert.match(email.text, /Time: 2026-12-15T12:34:56\.000Z/);
  assert.match(email.text, /Error: disk unavailable/);
  assert.deepEqual([...email.to], ['alerts@example.com']);
});
