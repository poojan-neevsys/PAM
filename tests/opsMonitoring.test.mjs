import test from 'node:test';
import assert from 'node:assert/strict';
import { errorText, logEvent } from '../dist/opsMonitoring.js';

test('logEvent writes a structured JSON line to the level-appropriate stream', () => {
  const originalWrite = process.stdout.write;
  let output = '';
  process.stdout.write = (chunk) => {
    output += String(chunk);
    return true;
  };
  try {
    logEvent('info', 'test.event', { count: 2, enabled: true });
  } finally {
    process.stdout.write = originalWrite;
  }

  assert.ok(output.endsWith('\n'));
  const record = JSON.parse(output.trim());
  assert.equal(record.level, 'info');
  assert.equal(record.event, 'test.event');
  assert.equal(record.count, 2);
  assert.equal(record.enabled, true);
  assert.equal(typeof record.time, 'string');
});

test('logEvent sends error events to stderr', () => {
  const originalWrite = process.stderr.write;
  let output = '';
  process.stderr.write = (chunk) => {
    output += String(chunk);
    return true;
  };
  try {
    logEvent('error', 'operation.failed', { job: 'SYNC' });
  } finally {
    process.stderr.write = originalWrite;
  }

  const record = JSON.parse(output.trim());
  assert.equal(record.level, 'error');
  assert.equal(record.event, 'operation.failed');
  assert.equal(record.job, 'SYNC');
});

test('errorText converts errors and non-Error values to text', () => {
  assert.equal(errorText(new Error('failed')), 'failed');
  assert.equal(errorText('failed'), 'failed');
  assert.equal(errorText(null), 'null');
});
