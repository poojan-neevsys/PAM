import { nextReminderInstant, readReminderTime, sendDailyMpaNotifications } from './mpaDailyNotifications';
import type { ReminderTime } from './mpaDailyNotifications';
import { scheduledJobMailer } from './opsMonitoring';

// ST-023 (FR-MPA-14, PF-04, BR-MPA-50): the daily job entry point, run as `npm run mpa-daily-notifications`.
// AB#ST-052, criterion 1 (TR-JOB-05): by default the process stays running and runs the job every day at 8:00 AM ET.
// PAM_MPA_REMINDER_TIME may only be unset or 08:00; any other value is refused at start-up. With `--once` it runs the job a single time and exits,
// for an external scheduler that prefers to start the job itself.
// Settings come from the environment (PAM_MPA_*), the database from PAM_DB_PATH.

// Longest single timer delay Node supports (about 24.8 days); longer waits are split.
const MAX_TIMER_MS = 2 ** 31 - 1;

function runJob(dbPath: string): Promise<void> {
  // AB#ST-031, criterion 2: the scheduled email goes through the alerting mailer (email failure alert).
  return sendDailyMpaNotifications(dbPath, process.env, scheduledJobMailer)
    .then((result) => {
      // Only counts are written; no addresses or request content.
      process.stdout.write(`${JSON.stringify(result)}\n`);
    })
    .catch(() => {
      // Generic message: mail relay and database details are not shown to the scheduler.
      process.stderr.write('MPA daily notifications: the notifications could not be sent.\n');
      process.exitCode = 1;
    });
}

// AB#ST-023, criterion 1: waits until `at`, runs the job, then waits for the next reminder time.
function scheduleAt(dbPath: string, time: ReminderTime, at: number): void {
  const wait = at - Date.now();
  if (wait > 0) {
    setTimeout(() => scheduleAt(dbPath, time, at), Math.min(wait, MAX_TIMER_MS));
    return;
  }
  // The run for `at` is done; look for the next instant after it so the same reminder time is not run twice.
  void runJob(dbPath).then(() => scheduleAt(dbPath, time, nextReminderInstant(new Date(Math.max(Date.now(), at + 1)), time)));
}

if (require.main === module) {
  const dbPath = process.env.PAM_DB_PATH ?? 'pam.db';
  let time: ReminderTime | null = null;
  try {
    time = readReminderTime();
  } catch {
    // Generic message: the configured value is not echoed.
    process.stderr.write('MPA daily notifications: the reminder time is not configured correctly.\n');
    process.exitCode = 1;
  }
  if (time !== null) {
    if (process.argv.includes('--once')) {
      void runJob(dbPath);
    } else {
      scheduleAt(dbPath, time, nextReminderInstant(new Date(), time));
    }
  }
}
