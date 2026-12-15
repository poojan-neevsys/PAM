import { deactivateInactiveAccounts, sendInactivityWarnings } from './inactivityWarning';

// AB#ST-029 (N-08): the inactivity warning job entry point, run as `npm run inactivity-warning`. It runs the job once and exits,
// for an external scheduler (the same pattern as the usage capture job). Nothing is sent while PAM_FEATURE_INACTIVITYEMAILS is
// not "true". The database comes from PAM_DB_PATH.
// AB#ST-030 (N-09): the same run also deactivates accounts with 45 days without sign-in and sends the "Account deactivated" email.

if (require.main === module) {
  const dbPath = process.env.PAM_DB_PATH ?? 'pam.db';
  (async () => {
    const warningsSent = await sendInactivityWarnings(dbPath);
    const accountsDeactivated = await deactivateInactiveAccounts(dbPath);
    return { warningsSent, accountsDeactivated };
  })()
    .then((counts) => {
      // Only the counts are written; no addresses or names.
      process.stdout.write(`${JSON.stringify(counts)}\n`);
    })
    .catch(() => {
      // Generic message: mail relay and database details are not shown to the scheduler.
      process.stderr.write('Inactivity warning: the warnings could not be sent.\n');
      process.exitCode = 1;
    });
}
