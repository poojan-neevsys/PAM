import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { HOUR_MS } from './schedule';

// AB#ST-020, criterion 4 (FR-JOB-07): a job never overlaps itself, also across processes and application instances. Each run
// holds a row in UPV2_JOB_LOCK (one row per job code) while it runs. The row is taken with one atomic upsert that only succeeds
// when no unexpired lock exists, so a second run waits (polls) until the first run releases the row. A lock left by a crashed
// run expires after JOB_LOCK_LEASE_MS and is then taken over. Assumption: the lease is longer than any job run.
// Runs of the same job code in this process are also queued in order (runQueues); different jobs do not wait for each other.
const JOB_LOCK_LEASE_MS = 6 * HOUR_MS;

const JOB_LOCK_POLL_MS = 1_000;

const runQueues = new Map<string, Promise<void>>();

// AB#ST-020, criterion 4: the lock table, created on first use.
export function ensureJobLockSchema(db: DatabaseSync): void {
  db.exec(`
CREATE TABLE IF NOT EXISTS UPV2_JOB_LOCK (
  JOB_CODE TEXT PRIMARY KEY,
  OWNER TEXT NOT NULL,
  EXPIRES_AT INTEGER NOT NULL
);
`);
}

// Takes the lock for the job code when it is free or expired. Returns true when this owner now holds it.
function tryAcquireJobLock(
  dbPath: string,
  code: string,
  owner: string,
  nowMs: number,
  leaseMs: number = JOB_LOCK_LEASE_MS
): boolean {
  const db = new DatabaseSync(dbPath);
  try {
    ensureJobLockSchema(db);
    const result = db
      .prepare(
        `INSERT INTO UPV2_JOB_LOCK (JOB_CODE, OWNER, EXPIRES_AT) VALUES (?, ?, ?)
         ON CONFLICT(JOB_CODE) DO UPDATE SET OWNER = excluded.OWNER, EXPIRES_AT = excluded.EXPIRES_AT
         WHERE UPV2_JOB_LOCK.EXPIRES_AT <= ?`
      )
      .run(code, owner, nowMs + leaseMs, nowMs);
    return Number(result.changes) === 1;
  } finally {
    db.close();
  }
}

// A database that is busy with another run's write is not an error here: the caller tries again.
function isBusyError(e: unknown): boolean {
  return e instanceof Error && /locked|busy/i.test(e.message);
}

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Waits until this run holds the job lock; returns the owner token that releases it.
async function acquireJobLock(dbPath: string, code: string): Promise<string> {
  const owner = randomUUID();
  for (;;) {
    let acquired = false;
    try {
      acquired = tryAcquireJobLock(dbPath, code, owner, Date.now());
    } catch (e) {
      if (!isBusyError(e)) throw e;
    }
    if (acquired) return owner;
    await pause(JOB_LOCK_POLL_MS);
  }
}

function releaseJobLock(dbPath: string, code: string, owner: string): void {
  const db = new DatabaseSync(dbPath);
  try {
    ensureJobLockSchema(db);
    db.prepare('DELETE FROM UPV2_JOB_LOCK WHERE JOB_CODE = ? AND OWNER = ?').run(code, owner);
  } finally {
    db.close();
  }
}

// AB#PAM-10, criterion 3: runs the task only when the job lock is free right now, across processes. The lock is taken with the same
// atomic upsert as the chain's runs, and released after the task. Returns false, without running the task, when another run holds it
// (the caller logs the skip). A lock left by a crashed run expires after leaseMs.
export async function runIfJobFree(
  dbPath: string,
  code: string,
  leaseMs: number,
  task: () => Promise<void>
): Promise<boolean> {
  const owner = randomUUID();
  let acquired = false;
  try {
    acquired = tryAcquireJobLock(dbPath, code, owner, Date.now(), leaseMs);
  } catch (e) {
    if (!isBusyError(e)) throw e;
  }
  if (!acquired) return false;
  try {
    await task();
  } finally {
    releaseJobLock(dbPath, code, owner);
  }
  return true;
}

// Runs the task while holding the job lock. The task runs only after the lock is taken, so it sees the job's current switch state.
export function runExclusive<T>(dbPath: string, code: string, task: () => Promise<T>): Promise<T> {
  const previous = runQueues.get(code) ?? Promise.resolve();
  const run = previous.then(async () => {
    const owner = await acquireJobLock(dbPath, code);
    try {
      return await task();
    } finally {
      releaseJobLock(dbPath, code, owner);
    }
  });
  const settled = run.then(
    () => undefined,
    () => undefined
  );
  runQueues.set(code, settled);
  void settled.then(() => {
    if (runQueues.get(code) === settled) runQueues.delete(code);
  });
  return run;
}
