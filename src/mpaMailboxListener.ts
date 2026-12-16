import * as fs from 'node:fs';
import * as path from 'node:path';
import { processMpaIntakeMessage } from './mpaIntake';

// AB#ST-019, criterion 1 (FR-JOB-06): the MPA mailbox listener runs continuously and polls the mailbox at least every
// 2 minutes. The mailbox is a folder of intake messages (one JSON document per email, the MpaIntakeMessage format of
// mpaIntake.ts) that the mail transport writes to PAM_MPA_MAILBOX_DIR.
// AB#ST-053, criterion 1 (TR-JOB-06, TR-INT-03): this polling job is the reader of the PMS payment request mailbox. The
// PMS payment request emails arrive in that folder; each poll reads the new ones and hands them to the intake.
// Assumption: the mail transport drops each email into that folder; no mail server is contacted by this listener.

// AB#ST-019, criterion 1: the longest allowed gap between two polls (2 minutes).
export const MAX_MAILBOX_POLL_SECONDS = 120;
export const DEFAULT_MAILBOX_POLL_SECONDS = 60;

export interface MpaMailboxSettings {
  // pam.mpa.mailboxDirectory (PAM_MPA_MAILBOX_DIR): the folder the transport writes intake messages to.
  directory: string;
  // pam.mpa.mailboxPollSeconds (PAM_MPA_MAILBOX_POLL_SECONDS): seconds between polls, 1 to 120, default 60.
  pollSeconds: number;
}

export function readMpaMailboxSettings(env: Record<string, string | undefined> = process.env): MpaMailboxSettings {
  const directory = (env.PAM_MPA_MAILBOX_DIR ?? '').trim();
  if (directory === '') throw new Error('MPA mailbox: the mailbox folder is not configured.');
  const rawPoll = (env.PAM_MPA_MAILBOX_POLL_SECONDS ?? '').trim();
  let pollSeconds = DEFAULT_MAILBOX_POLL_SECONDS;
  if (rawPoll !== '') {
    if (!/^\d+$/.test(rawPoll)) throw new Error('MPA mailbox: the poll interval is not configured correctly.');
    pollSeconds = Number(rawPoll);
  }
  // AB#ST-019, criterion 1: an interval longer than 2 minutes is refused, not silently changed.
  if (pollSeconds < 1 || pollSeconds > MAX_MAILBOX_POLL_SECONDS) {
    throw new Error('MPA mailbox: the poll interval is not configured correctly.');
  }
  return { directory, pollSeconds };
}

export interface MpaMailboxPollResult {
  found: number;
  processed: number;
  failed: number;
}

// AB#ST-053, criterion 1 (TR-JOB-06): one poll of the mailbox folder reads the new PMS payment request emails. Each new
// message file (*.json, in name order) is read and handed to processMpaIntakeMessage, which stores every email it is given
// (PAM_EMAIL_RECEIVED). The message is then moved to "processed" or, when it could not be read or handled, to "failed".
// Messages in "failed" are not retried. Files already claimed by another poll are skipped.
export async function pollMpaMailboxOnce(
  dbPath: string,
  settings: MpaMailboxSettings,
  env: Record<string, string | undefined> = process.env
): Promise<MpaMailboxPollResult> {
  const inbox = settings.directory;
  const processingDir = path.join(inbox, 'processing');
  const processedDir = path.join(inbox, 'processed');
  const failedDir = path.join(inbox, 'failed');
  fs.mkdirSync(processingDir, { recursive: true });
  fs.mkdirSync(processedDir, { recursive: true });
  fs.mkdirSync(failedDir, { recursive: true });
  const files = fs
    .readdirSync(inbox, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.json'))
    .map((entry) => entry.name)
    .sort();
  let processed = 0;
  let failed = 0;
  for (const name of files) {
    // AB#ST-019, criterion 1: a message is claimed by an atomic rename into "processing" before it is handled, so
    // overlapping polls never process the same message twice. A file another poll already claimed is skipped.
    const source = path.join(inbox, name);
    const claimed = path.join(processingDir, name);
    try {
      fs.renameSync(source, claimed);
    } catch {
      continue;
    }
    let ok = true;
    try {
      const raw: unknown = JSON.parse(fs.readFileSync(claimed, 'utf8'));
      await processMpaIntakeMessage(dbPath, raw, env);
    } catch {
      // Details of the message are not kept in the job log; the file is moved aside for a person to look at.
      ok = false;
    }
    fs.renameSync(claimed, path.join(ok ? processedDir : failedDir, name));
    if (ok) processed += 1;
    else failed += 1;
  }
  return { found: files.length, processed, failed };
}

// AB#ST-019, criterion 1: runs the task immediately and then on a fixed cadence of intervalMs, so a new poll starts at
// most intervalMs after the previous one started, even when a poll is slow. A tick does not wait for the previous poll
// to finish; duplicate processing is prevented by the file claim in pollMpaMailboxOnce.
export function runMpaMailboxListener(task: () => Promise<unknown>, intervalMs: number): void {
  const run = () => {
    void task().catch(() => undefined);
  };
  run();
  setInterval(run, intervalMs);
}
