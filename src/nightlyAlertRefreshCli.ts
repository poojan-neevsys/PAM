import { refreshNightlyAlerts } from './nightlyAlertRefresh';

// AB#ST-012 (FR-ALR-01, PF-09): the nightly alert refresh entry point, run as `npm run nightly-alert-refresh` after the
// nightly load. Runs once and exits. The database comes from PAM_DB_PATH.

if (require.main === module) {
  const dbPath = process.env.PAM_DB_PATH ?? 'pam.db';
  try {
    const result = refreshNightlyAlerts(dbPath);
    // Only counts are written; no grant or recipient details.
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } catch {
    // Generic message: database details are not shown to the scheduler.
    process.stderr.write('Nightly alert refresh: the alerts could not be refreshed.\n');
    process.exitCode = 1;
  }
}
