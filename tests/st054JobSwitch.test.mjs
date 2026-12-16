import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { isJobOn, nightlyJobStates, setJobSwitch } from '../dist/nightlyChain.js';

test('job switch persists off and on states for a nightly job', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pam-st054-'));
  const dbPath = join(dir, 'pam.db');
  const env = {};
  try {
    assert.equal(isJobOn(dbPath, 'REFERENCE_DATA', env), true);

    setJobSwitch(dbPath, 'REFERENCE_DATA', false, 'admin@example.test', new Date('2026-01-02T03:04:05.000Z'));
    assert.equal(isJobOn(dbPath, 'REFERENCE_DATA', env), false);
    assert.equal(nightlyJobStates(dbPath, env).get('REFERENCE_DATA'), false);

    setJobSwitch(dbPath, 'REFERENCE_DATA', true, 'admin@example.test', new Date('2026-01-02T03:05:05.000Z'));
    assert.equal(isJobOn(dbPath, 'REFERENCE_DATA', env), true);
    assert.equal(nightlyJobStates(dbPath, env).get('REFERENCE_DATA'), true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('job switch rejects unknown job codes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pam-st054-'));
  const dbPath = join(dir, 'pam.db');
  try {
    assert.throws(
      () => setJobSwitch(dbPath, 'UNKNOWN_JOB', false, 'admin@example.test', new Date()),
      /Unknown job/
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
