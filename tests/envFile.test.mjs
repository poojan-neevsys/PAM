import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { loadEnvFile, parseEnvText } = require('../dist/envFile.js');

test('parseEnvText parses assignments, optional export, quotes, and inline comments', () => {
  const parsed = parseEnvText([
    '# comment',
    '',
    'PORT=3000',
    'export PAM_NAME="safe value"',
    "PAM_OTHER='another value'",
    'PAM_LABEL=value # trailing comment',
    'not an assignment',
    'INVALID-NAME=ignored',
  ].join('\n'));

  assert.deepEqual(parsed, {
    PORT: '3000',
    PAM_NAME: 'safe value',
    PAM_OTHER: 'another value',
    PAM_LABEL: 'value',
  });
});

test('loadEnvFile loads values without replacing values already present in the environment', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pam-env-test-'));
  const file = path.join(dir, '.env');
  try {
    fs.writeFileSync(file, 'PAM_FROM_FILE=loaded\nPAM_PRESET=file-value\n');
    const env = { PAM_PRESET: 'process-value' };

    assert.equal(loadEnvFile(file, env), true);
    assert.equal(env.PAM_FROM_FILE, 'loaded');
    assert.equal(env.PAM_PRESET, 'process-value');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('loadEnvFile returns false when the file does not exist', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pam-env-test-'));
  try {
    assert.equal(loadEnvFile(path.join(dir, 'missing.env'), {}), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
