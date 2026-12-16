import { deactivateInactiveAccounts, sendInactivityWarnings } from './inactivityWarning';
import { isInactivityEmailsEnabled } from './featureFlags';
import { easternInstantOnDay, sleepUntil } from './nightlyChain';

// AB#ST-029 (N-08): the inactivity warning job entry point, run as `npm run inactivity-warning`. It runs once and exits, for an
// external scheduler (the same pattern as the usage capture job). Nothing is sent while PAM_FEATURE_INACTIVITYEMAILS is not
// "true" (the switch is off in Production). The database comes from PAM_DB_PATH.
// AB#ST-030 (N-09): the 45-day job also deactivates accounts with 45 days without sign-in and sends the "Account deactivated" email.
// AB#ST-051, criterion 1 (TR-JOB-04): the 45-day job runs at 5:00 AM ET and the 30-day warning at 5:15 AM ET. Each job has its own
// timer and runs only at its own slot, so a slow run never delays the other job. Assumption: a job whose slot passed more than
// SLOT_START_GRACE_MS before the CLI reached it is not run late; it is skipped for the day and logged.
// AB#ST-051, criterion 2 (TR-JOB-04): with the switch off (Production) nothing waits or runs.

const ACCOUNT_DEACTIVATION_AT_ET = '05:00';
const INACTIVITY_WARNING_AT_ET = '05:15';
const SLOT_START_GRACE_MS = 5 * 60_000;

if (require.main === module) {
  const dbPath = process.env.PAM_DB_PATH ?? 'pam.db';
  (async () => {
    if (!isInactivityEmailsEnabled(process.env)) return { accountsDeactivated: 0, warningsSent: 0 };
    let failed = false;
    // Each job is independent: a failure in one does not stop the other. A failure is reported at the end.
    const runInSlot = async (at: string, job: () => Promise<number>): Promise<number> => {
      const dueAt = easternInstantOnDay(new Date(), at);
      if (Date.now() - dueAt.getTime() > SLOT_START_GRACE_MS) {
        process.stderr.write(`Inactivity reminder for ${at} ET missed its slot and was not run.\n`);
        return 0;
      }
      await sleepUntil(dueAt);
      try {
        return await job();
      } catch {
        failed = true;
        return 0;
      }
    };
    const [accountsDeactivated, warningsSent] = await Promise.all([
      runInSlot(ACCOUNT_DEACTIVATION_AT_ET, () => deactivateInactiveAccounts(dbPath)),
      runInSlot(INACTIVITY_WARNING_AT_ET, () => sendInactivityWarnings(dbPath)),
    ]);
    if (failed) throw new Error('Inactivity reminders failed.');
    return { accountsDeactivated, warningsSent };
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
