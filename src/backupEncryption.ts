// AB#ST-004, criterion 2: PAM backups are encrypted at rest with AES-256-GCM (FIPS-approved algorithm, Node.js crypto).
// The 32-byte key comes from PAM_BACKUP_ENCRYPTION_KEY (base64), which the hosting platform supplies from its key store.
// No key is stored in code. A backup is written or restored only when the key is valid; otherwise the operation fails.

import crypto from 'node:crypto';
import fs from 'node:fs';

type Env = Record<string, string | undefined>;

const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
// File header: identifies an encrypted PAM backup and its format version.
const MAGIC = Buffer.from('PAMBKP01', 'utf8');

// AB#ST-004, criterion 2: the message shown when backup encryption cannot be used; null when the key is valid.
export function backupEncryptionError(env: Env = process.env): string | null {
  return backupKeyProblem(env);
}

function backupKeyProblem(env: Env): string | null {
  const raw = (env.PAM_BACKUP_ENCRYPTION_KEY ?? '').trim();
  if (raw === '') {
    return 'Backup encryption is not configured. Set PAM_BACKUP_ENCRYPTION_KEY to a base64 encoded 256-bit key.';
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(raw) || Buffer.from(raw, 'base64').length !== KEY_BYTES) {
    return 'PAM_BACKUP_ENCRYPTION_KEY must be a base64 encoded 256-bit key.';
  }
  return null;
}

// AB#ST-004, criterion 2: the backup key, or an error when it is missing or invalid.
export function backupKeyFrom(env: Env = process.env): Buffer {
  const problem = backupKeyProblem(env);
  if (problem) throw new Error(problem);
  return Buffer.from((env.PAM_BACKUP_ENCRYPTION_KEY ?? '').trim(), 'base64');
}

// AB#ST-004, criterion 2: encrypts backup bytes. Layout: header | 12-byte IV | 16-byte auth tag | ciphertext.
export function encryptBackup(plain: Buffer, key: Buffer): Buffer {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), body]);
}

// AB#ST-004, criterion 2: decrypts backup bytes. Throws when the file is not a PAM backup or was altered.
export function decryptBackup(data: Buffer, key: Buffer): Buffer {
  const headerLength = MAGIC.length + IV_BYTES + TAG_BYTES;
  if (data.length < headerLength || !data.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error('The file is not an encrypted PAM backup.');
  }
  const iv = data.subarray(MAGIC.length, MAGIC.length + IV_BYTES);
  const tag = data.subarray(MAGIC.length + IV_BYTES, headerLength);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data.subarray(headerLength)), decipher.final()]);
}

// AB#ST-004, criterion 2: writes an encrypted copy of a database file to the backup path (owner-only permissions).
export function writeEncryptedBackup(dbPath: string, backupPath: string, env: Env = process.env): void {
  const key = backupKeyFrom(env);
  const encrypted = encryptBackup(fs.readFileSync(dbPath), key);
  fs.writeFileSync(backupPath, encrypted, { mode: 0o600 });
}

// AB#ST-004, criterion 2: restores a database file from an encrypted backup.
export function restoreEncryptedBackup(backupPath: string, dbPath: string, env: Env = process.env): void {
  const key = backupKeyFrom(env);
  const plain = decryptBackup(fs.readFileSync(backupPath), key);
  fs.writeFileSync(dbPath, plain, { mode: 0o600 });
}
