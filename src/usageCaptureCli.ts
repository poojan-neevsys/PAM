import { isUsageCaptureEnabled } from './featureFlags';
import { captureDailyUsage } from './usageCapture';

// AB#ST-012 (FR-MET-01): the daily usage capture entry point, run as `npm run usage-capture`. The database comes from
// PAM_DB_PATH. The jobs run only when PAM_FEATURE_USAGECAPTURE is "true" (AB#ST-012, criterion 1: "switched on").

if (require.main === module) {
  if (!isUsageCaptureEnabled()) {
    process.stdout.write('Usage capture is switched off (PAM_FEATURE_USAGECAPTURE).\n');
  } else {
    const dbPath = process.env.PAM_DB_PATH ?? 'pam.db';
    try {
      // Only row counts are written; no user, grant or database details.
      const counts = captureDailyUsage(dbPath);
      process.stdout.write(`${JSON.stringify(counts)}\n`);
    } catch {
      // Generic message: database details are not shown to the scheduler.
      process.stderr.write('Usage capture: the capture could not be run.\n');
      process.exitCode = 1;
    }
  }
}
