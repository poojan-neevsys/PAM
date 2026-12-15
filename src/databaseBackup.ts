// AB#ST-020 (NFR-AVL-03): daily database backup with a tested restore. Recovery objectives: recovery point 24 hours (at most
// 24 hours of data lost) and recovery time 8 hours. The backup is taken once a day by `npm run database-backup`, encrypted with
// the key of backupEncryption.ts (ST-004). Each run measures the recovery point and the recovery time before it returns.
// Assumption: the backup file is kept at PAM_BACKUP_PATH (default: the database path with ".backup" appended).
// Assumption: the time of a backup is the modification time of the encrypted backup file (set when the file is written).

import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { backupEncryptionError, restoreEncryptedBackup, writeEncryptedBackup } from './backupEncryption';

type Env = Record<string, string | undefined>;

const HOUR_MS = 60 * 60 * 1000;

// AB#ST-020, criterion 2 (NFR-AVL-03): the recovery objectives. Recovery point: at most 24 hours of data lost.
// Recovery time: the restore takes at most 8 hours.
export const RECOVERY_POINT_HOURS = 24;
export const RECOVERY_TIME_HOURS = 8;

// AB#ST-020, criterion 2: true when a recovery meets both objectives (data loss and recovery time, in milliseconds).
export function meetsRecoveryObjectives(dataLossMs: number, recoveryMs: number): boolean {
  return dataLossMs <= RECOVERY_POINT_HOURS * HOUR_MS && recoveryMs <= RECOVERY_TIME_HOURS * HOUR_MS;
}

// The backup file: PAM_BACKUP_PATH when it is set, otherwise the database path with ".backup" appended.
export function backupPathFrom(dbPath: string, env: Env = process.env): string {
  const configured = (env.PAM_BACKUP_PATH ?? '').trim();
  return configured !== '' ? configured : `${dbPath}.backup`;
}

// AB#ST-020, criterion 1: writes an encrypted daily backup of the database. The copy is taken with VACUUM INTO, so it is a
// consistent snapshot even while the database is in use. The encrypted file is written beside the backup path and renamed
// into place only when complete, so a failed run keeps the previous good backup.
export function backupDatabase(dbPath: string, backupPath: string, env: Env = process.env): void {
  const problem = backupEncryptionError(env);
  if (problem) throw new Error(problem);
  const snapshot = `${backupPath}.${randomUUID()}.snapshot`;
  const partial = `${backupPath}.${randomUUID()}.partial`;
  try {
    const db = new DatabaseSync(dbPath);
    try {
      db.prepare('VACUUM INTO ?').run(snapshot);
    } finally {
      db.close();
    }
    fs.chmodSync(snapshot, 0o600);
    writeEncryptedBackup(snapshot, partial, env);
    fs.renameSync(partial, backupPath);
  } finally {
    // The plain snapshot holds personal data, so it is always removed.
    fs.rmSync(snapshot, { force: true });
    fs.rmSync(partial, { force: true });
  }
}

// AB#ST-020, criterion 1: opens a restored database file and checks it (integrity check and table count). Returns the number
// of tables. Throws when the check fails or the database contains no tables.
function checkRestoredDatabase(path: string): number {
  const db = new DatabaseSync(path);
  let tables = 0;
  try {
    const check = db.prepare('PRAGMA integrity_check').get() as unknown as { integrity_check: string };
    if (String(check.integrity_check) !== 'ok') throw new Error('The restored database failed the integrity check.');
    const row = db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table'").get() as unknown as { n: number };
    tables = Number(row.n);
  } finally {
    db.close();
  }
  if (tables === 0) throw new Error('The restored database contains no tables.');
  return tables;
}

export interface RecoveryResult {
  // Number of tables in the recovered database.
  tables: number;
  // AB#ST-020, criterion 2: data lost = time from the backup to the failure, in milliseconds.
  dataLossMs: number;
  // AB#ST-020, criterion 2: time the recovery took (restore and check), in milliseconds.
  recoveryMs: number;
  // AB#ST-020, criterion 2: true when both the recovery point and the recovery time objectives are met.
  withinObjectives: boolean;
}

// AB#ST-020, criteria 1-2: performs a recovery from the encrypted backup into the target database file. The backup is decrypted
// into a staging file beside the target, checked, and renamed over the target only when the check passes. Data loss is the age
// of the backup at failedAt. Throws when the recovery fails; the staging file is removed in every case.
export function recoverDatabase(
  backupPath: string,
  targetPath: string,
  env: Env = process.env,
  failedAt: number = Date.now()
): RecoveryResult {
  const problem = backupEncryptionError(env);
  if (problem) throw new Error(problem);
  const backupTime = fs.statSync(backupPath).mtimeMs;
  const dataLossMs = Math.max(0, failedAt - backupTime);
  const staging = `${targetPath}.${randomUUID()}.recovering`;
  const started = Date.now();
  try {
    restoreEncryptedBackup(backupPath, staging, env);
    const tables = checkRestoredDatabase(staging);
    fs.renameSync(staging, targetPath);
    const recoveryMs = Date.now() - started;
    return { tables, dataLossMs, recoveryMs, withinObjectives: meetsRecoveryObjectives(dataLossMs, recoveryMs) };
  } finally {
    fs.rmSync(staging, { force: true });
  }
}

export interface DailyBackupResult {
  backedUp: boolean;
  restoreTested: boolean;
  tables: number;
  // AB#ST-020, criterion 2: age of the backup held before this run (the data a failure just before the run would lose), in ms.
  // Zero when there was no earlier backup (first run).
  previousBackupAgeMs: number;
  // AB#ST-020, criterion 2: time the tested recovery took, in milliseconds.
  recoveryMs: number;
  // AB#ST-020, criterion 2: true when both recovery objectives are met.
  withinObjectives: boolean;
}

// AB#ST-020, criteria 1-2: one daily run. Measures the age of the backup held before the run (the recovery point), writes the new
// encrypted backup, then tests a recovery from that new backup into a scratch file (the recovery time). Throws when a step fails;
// the caller reports a generic message.
export function runDailyBackup(dbPath: string, env: Env = process.env, now: number = Date.now()): DailyBackupResult {
  const backupPath = backupPathFrom(dbPath, env);
  let previousBackupAgeMs = 0;
  if (fs.existsSync(backupPath)) previousBackupAgeMs = Math.max(0, now - fs.statSync(backupPath).mtimeMs);
  backupDatabase(dbPath, backupPath, env);
  const scratch = `${backupPath}.${randomUUID()}.restore-test`;
  let recovery: RecoveryResult;
  try {
    recovery = recoverDatabase(backupPath, scratch, env, now);
  } finally {
    fs.rmSync(scratch, { force: true });
  }
  return {
    backedUp: true,
    restoreTested: true,
    tables: recovery.tables,
    previousBackupAgeMs,
    recoveryMs: recovery.recoveryMs,
    withinObjectives: meetsRecoveryObjectives(previousBackupAgeMs, recovery.recoveryMs),
  };
}
