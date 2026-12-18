import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  TLS_MIN_VERSION,
  readTlsFiles,
  transportConfigError,
} from '../dist/transportSecurity.js';

test('TLS minimum is TLS 1.2', () => {
  assert.equal(TLS_MIN_VERSION, 'TLSv1.2');
});

test('readTlsFiles returns the configured certificate and key contents', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pam-transport-'));
  try {
    const certPath = join(dir, 'cert.pem');
    const keyPath = join(dir, 'key.pem');
    writeFileSync(certPath, 'certificate');
    writeFileSync(keyPath, 'private-key');

    const files = readTlsFiles({ PAM_TLS_CERT_PATH: certPath, PAM_TLS_KEY_PATH: keyPath });
    assert.ok(files);
    assert.equal(files.cert.toString(), readFileSync(certPath, 'utf8'));
    assert.equal(files.key.toString(), readFileSync(keyPath, 'utf8'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('readTlsFiles returns null when either TLS file path is missing', () => {
  assert.equal(readTlsFiles({ PAM_TLS_CERT_PATH: '/cert.pem' }), null);
  assert.equal(readTlsFiles({ PAM_TLS_KEY_PATH: '/key.pem' }), null);
});

test('transportConfigError requires TLS files or the platform TLS setting', () => {
  assert.notEqual(transportConfigError({}), null);
  assert.equal(transportConfigError({ PAM_TLS_TERMINATED_BY_PLATFORM: 'true' }), null);
  assert.equal(
    transportConfigError({ PAM_TLS_CERT_PATH: '/cert.pem', PAM_TLS_KEY_PATH: '/key.pem' }),
    null
  );
});