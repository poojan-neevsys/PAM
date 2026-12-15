import { smtpMailer } from './mailer';
import type { Mailer, OutgoingEmail } from './mailer';
import { isValidEmailAddress, readMpaRoutingSettings, uniqueEmails } from './mpaRouting';

// AB#ST-031 (N-10): the system email "Job failure". It is sent to JOB_ALERT_RECEIVERS when a scheduled job fails, and it
// gives the process name, the time and the error of the failed run.
// Assumption: JOB_ALERT_RECEIVERS is an environment setting holding a comma- or semicolon-separated list of email addresses.
// Assumption: the email is sent from the no-reply address (PAM_MPA_NO_REPLY_ADDRESS, display name "No Reply"), as the other
// system emails are. It goes straight to the alert receivers (no test-mode redirect).
// Assumption: the body wording is a plain placeholder until the BA confirms the N-10 text.
// Assumption: the error text is the message the job reported, on one line and shortened to 500 characters.

export const JOB_FAILURE_SUBJECT = 'Job failure';
const MAX_ERROR_LENGTH = 500;

// One failed scheduled run.
export interface JobFailure {
  // Job code (for example "HISTORY").
  code: string;
  // Process name shown in the email (for example "History").
  name: string;
  // Time the failure was recorded.
  failedAt: Date;
  // Error message reported by the job; may be empty.
  error: string;
}

// AB#ST-031, criterion 1: the alert receivers from JOB_ALERT_RECEIVERS. Invalid entries are dropped; duplicates are removed.
export function readJobAlertReceivers(env: Record<string, string | undefined> = process.env): string[] {
  return uniqueEmails((env.JOB_ALERT_RECEIVERS ?? '').split(/[;,]/)).filter((address) => isValidEmailAddress(address));
}

// Single-line text: line breaks and runs of white space are collapsed, and the length is capped.
function oneLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, MAX_ERROR_LENGTH);
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// AB#ST-031, criterion 1 (N-10): the "Job failure" email with the process name, the time and the error.
export function buildJobFailureEmail(job: JobFailure, to: string[], noReplyAddress: string): OutgoingEmail {
  if (noReplyAddress === '') throw new Error('MPA no-reply address is not configured.');
  const name = oneLine(job.name);
  const time = job.failedAt.toISOString();
  const error = oneLine(job.error) || 'No error message was reported.';
  const intro = 'A scheduled job in Post-Award Manager (PAM) has failed.';
  const text = [
    'Hello,',
    '',
    intro,
    '',
    `Process: ${name}`,
    `Time: ${time}`,
    `Error: ${error}`,
    '',
    'Thank you,',
    'PAM Support Team',
  ].join('\n');
  const html = [
    '<p>Hello,</p>',
    `<p>${escapeHtml(intro)}</p>`,
    `<p>Process: ${escapeHtml(name)}<br>Time: ${escapeHtml(time)}<br>Error: ${escapeHtml(error)}</p>`,
    '<p>Thank you,<br>PAM Support Team</p>',
  ].join('');
  return {
    from: { name: 'No Reply', email: noReplyAddress },
    to,
    cc: [],
    bcc: [],
    subject: `${JOB_FAILURE_SUBJECT}: ${name}`,
    text,
    html,
    attachments: [],
  };
}

// AB#ST-031, criterion 1 (N-10): sends the "Job failure" email to JOB_ALERT_RECEIVERS. Returns false (nothing sent) when no
// valid receiver is configured.
export async function sendJobFailureEmail(
  job: JobFailure,
  env: Record<string, string | undefined> = process.env,
  mailer: Mailer = smtpMailer
): Promise<boolean> {
  const to = readJobAlertReceivers(env);
  if (to.length === 0) return false;
  const settings = readMpaRoutingSettings(env);
  await mailer(buildJobFailureEmail(job, to, settings.noReplyAddress));
  return true;
}
