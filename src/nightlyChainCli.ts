import { runNightlyChain, sleepUntil } from './nightlyChain';

// AB#ST-015 (FR-ALR-01, PF-09): the nightly load and alert refresh chain entry point, run as `npm run nightly-chain`.
// Runs every step once, in order, each at its scheduled Eastern time (AB#ST-015, criterion 1), and exits. The database
// comes from PAM_DB_PATH.

if (require.main === module) {
  const dbPath = process.env.PAM_DB_PATH ?? 'pam.db';
  runNightlyChain(dbPath, undefined, () => new Date(), { waitUntil: sleepUntil })
    .then((result) => {
      // Only job codes are written; no grant, recipient or database details.
      process.stdout.write(`${JSON.stringify(result)}\n`);
      if (result.failedJob !== null) process.exitCode = 1;
    })
    .catch(() => {
      // Generic message: database details are not shown to the scheduler.
      process.stderr.write('Nightly chain: the chain could not be run.\n');
      process.exitCode = 1;
    });
}
