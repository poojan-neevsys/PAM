import { runDailyBackup } from './databaseBackup';
import { sendJobFailureEmail } from './jobFailureEmail';

// AB#ST-020 (NFR-AVL-03): the daily database backup entry point, run as `npm run database-backup` once a day. The database
// comes from PAM_DB_PATH and the backup file from PAM_BACKUP_PATH. The run writes the encrypted backup, tests its recovery and
// checks the recovery objectives. A failed run exits with code 1 and sends the "Job failure" email (ST-031) to JOB_ALERT_RECEIVERS.

const FAILED_MESSAGE = 'Database backup: the backup or its restore test failed.';
const OBJECTIVES_MESSAGE = 'Database backup: the recovery objectives (recovery point 24 hours, recovery time 8 hours) were not met.';

async function main(): Promise<void> {
  const dbPath = process.env.PAM_DB_PATH ?? 'pam.db';
  let failure: string | null = null;
  try {
    // Only counts, times and flags are written; no database, file or key details.
    const result = runDailyBackup(dbPath);
    process.stdout.write(`${JSON.stringify(result)}\n`);
    if (!result.withinObjectives) failure = OBJECTIVES_MESSAGE;
  } catch {
    // Generic message: database and key details are not shown to the scheduler.
    failure = FAILED_MESSAGE;
  }
  if (failure === null) return;
  process.stderr.write(`${failure}\n`);
  process.exitCode = 1;
  try {
    await sendJobFailureEmail({ code: 'DBBACKUP', name: 'Database backup', failedAt: new Date(), error: failure });
  } catch {
    process.stderr.write('Database backup: the failure alert could not be sent.\n');
  }
}

if (require.main === module) {
  void main();
}
