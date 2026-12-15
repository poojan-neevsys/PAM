// AB#ST-004: transport and storage encryption. Settings are read from the environment at start-up (no secrets in code):
//   PAM_TLS_CERT_PATH, PAM_TLS_KEY_PATH  the TLS certificate and private key files PAM serves HTTPS with.
//   PAM_TLS_TERMINATED_BY_PLATFORM       'true' when the hosting platform terminates HTTPS in front of PAM.
//   PAM_FIPS_MODE                        'true' to run the crypto library in FIPS 140 mode.

import crypto from 'node:crypto';
import fs from 'node:fs';

type Env = Record<string, string | undefined>;

// AB#ST-004, criterion 1: the lowest TLS version PAM accepts (NFR-SEC-04: TLS 1.2 or higher).
export const TLS_MIN_VERSION = 'TLSv1.2' as const;

export interface TlsFiles {
  cert: Buffer;
  key: Buffer;
}

// AB#ST-004, criterion 1: the certificate and key PAM serves HTTPS with, or null when no files are configured.
export function readTlsFiles(env: Env = process.env): TlsFiles | null {
  const certPath = (env.PAM_TLS_CERT_PATH ?? '').trim();
  const keyPath = (env.PAM_TLS_KEY_PATH ?? '').trim();
  if (certPath === '' || keyPath === '') return null;
  return { cert: fs.readFileSync(certPath), key: fs.readFileSync(keyPath) };
}

// AB#ST-004, criterion 1: PAM does not start unless it serves HTTPS itself or the hosting platform terminates HTTPS for it.
export function transportConfigError(env: Env = process.env): string | null {
  if (readTlsFilesPresent(env)) return null;
  if ((env.PAM_TLS_TERMINATED_BY_PLATFORM ?? '').trim() === 'true') return null;
  return 'PAM serves HTTPS only. Set PAM_TLS_CERT_PATH and PAM_TLS_KEY_PATH, or set PAM_TLS_TERMINATED_BY_PLATFORM=true when the hosting platform terminates HTTPS.';
}

function readTlsFilesPresent(env: Env): boolean {
  return (env.PAM_TLS_CERT_PATH ?? '').trim() !== '' && (env.PAM_TLS_KEY_PATH ?? '').trim() !== '';
}

// AB#ST-004, criterion 1: true when the hosting platform terminates HTTPS in front of PAM (no certificate files here).
export function platformTerminatesTls(env: Env = process.env): boolean {
  return !readTlsFilesPresent(env) && (env.PAM_TLS_TERMINATED_BY_PLATFORM ?? '').trim() === 'true';
}

// AB#ST-004, criterion 1: behind platform TLS, PAM accepts a request only when the platform reports that the client
// connected over HTTPS (X-Forwarded-Proto: https). The platform must overwrite any client-supplied copy of this header.
export function isForwardedHttps(headers: Record<string, string | string[] | undefined>): boolean {
  const v = headers['x-forwarded-proto'];
  const first = (Array.isArray(v) ? v[0] : v ?? '').split(',')[0] ?? '';
  return first.trim().toLowerCase() === 'https';
}

// AB#ST-004, criterion 3: with PAM_FIPS_MODE=true the crypto library runs in FIPS 140 mode, using the FIPS-validated
// OpenSSL provider the hosting platform offers. Returns the message to show when that mode cannot be enabled.
export function fipsModeError(env: Env = process.env): string | null {
  if ((env.PAM_FIPS_MODE ?? '').trim() !== 'true') return null;
  try {
    crypto.setFips(true);
    return null;
  } catch {
    return 'PAM_FIPS_MODE=true, but this Node.js runtime has no FIPS 140 validated crypto provider. Run PAM on a FIPS-enabled runtime or unset PAM_FIPS_MODE.';
  }
}
