import { sendInactivityWarnings } from './inactivityWarning';

// AB#ST-029 (N-08): the inactivity warning job entry point, run as `npm run inactivity-warning`. It runs the job once and exits,
// for an external scheduler (the same pattern as the usage capture job). Nothing is sent while PAM_FEATURE_INACTIVITYEMAILS is
// not "true". The database comes from PAM_DB_PATH.

if (require.main === module) {
  const dbPath = process.env.PAM_DB_PATH ?? 'pam.db';
  sendInactivityWarnings(dbPath)
    .then((sent) => {
      // Only the count is written; no addresses or names.
      process.stdout.write(`${JSON.stringify({ warningsSent: sent })}\n`);
    })
    .catch(() => {
      // Generic message: mail relay and database details are not shown to the scheduler.
      process.stderr.write('Inactivity warning: the warnings could not be sent.\n');
      process.exitCode = 1;
    });
}
