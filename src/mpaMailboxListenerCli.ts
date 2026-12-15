import { pollMpaMailboxOnce, readMpaMailboxSettings, runMpaMailboxListener } from './mpaMailboxListener';
import type { MpaMailboxSettings } from './mpaMailboxListener';

// AB#ST-019, criterion 1 (FR-JOB-06): the MPA mailbox listener entry point, run as `npm run mpa-mailbox-listener`.
// By default the process stays running and polls the mailbox every pam.mpa.mailboxPollSeconds (PAM_MPA_MAILBOX_POLL_SECONDS,
// default 60, at most 120). With `--once` it polls a single time and exits, for an external scheduler.
// Settings come from the environment (PAM_MPA_*), the database from PAM_DB_PATH.
// Each poll writes one line to stdout (the job log) with the time and the counts only; no addresses or message content.

function pollJob(dbPath: string, settings: MpaMailboxSettings): Promise<void> {
  return pollMpaMailboxOnce(dbPath, settings)
    .then((result) => {
      process.stdout.write(`${JSON.stringify({ at: new Date().toISOString(), ...result })}\n`);
      if (result.failed > 0) process.exitCode = 1;
    })
    .catch(() => {
      // Generic message: file system and database details are not shown in the job log.
      process.stderr.write('MPA mailbox listener: the mailbox could not be polled.\n');
      process.exitCode = 1;
    });
}

if (require.main === module) {
  const dbPath = process.env.PAM_DB_PATH ?? 'pam.db';
  let settings: MpaMailboxSettings | null = null;
  try {
    settings = readMpaMailboxSettings();
  } catch {
    // Generic message: the configured values are not echoed.
    process.stderr.write('MPA mailbox listener: the mailbox is not configured correctly.\n');
    process.exitCode = 1;
  }
  if (settings !== null) {
    const config: MpaMailboxSettings = settings;
    if (process.argv.includes('--once')) {
      void pollJob(dbPath, config);
    } else {
      runMpaMailboxListener(() => pollJob(dbPath, config), config.pollSeconds * 1000);
    }
  }
}
