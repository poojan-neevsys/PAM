import * as fs from 'node:fs';
import * as path from 'node:path';
import { processMpaIntakeMessage } from './mpaIntake';
import type { MpaIntakeResult } from './mpaIntake';
import { processMpaDecisionEmail } from './mpaDecision';
import type { DecisionEmailResult } from './mpaDecision';
import { parseEml } from './emlParser';

// AB#PAM-10, criterion 1: each folder also reads .eml files (with their attachments). parseEml turns one into the same message
// object the JSON files hold, so both go through the same intake or decision handling.

// AB#ST-019, criterion 1 (FR-JOB-06): the MPA mailbox listener runs continuously and polls the mailbox at least every
// 2 minutes. The mailbox is a folder of intake messages (one JSON document per email, the MpaIntakeMessage format of
// mpaIntake.ts) that the mail transport writes to PAM_MPA_MAILBOX_DIR.
// AB#ST-053, criterion 1 (TR-JOB-06, TR-INT-03): this polling job is the reader of the PMS payment request mailbox. The
// PMS payment request emails arrive in that folder; each poll reads the new ones and hands them to the intake.
// Assumption: the mail transport drops each email into that folder; no mail server is contacted by this listener.
// AB#ST-057, criterion 2 (TR-INT-03, BR-MPA-33): the decision mailbox is a second folder (PAM_MPA_DECISION_MAILBOX_DIR) that
// holds the decision replies sent by reviewers. Each poll hands them to processMpaDecisionEmail, which records the decision
// with source "Email".

// AB#PAM-10, criterion 1 (security): the largest mailbox file (.json or .eml) that is read and parsed. Larger files are moved
// to "failed" without being loaded. Assumption: 5 MB covers a PMS email with its attachments.
export const MAX_MAILBOX_MESSAGE_BYTES = 5 * 1024 * 1024;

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

// AB#ST-057, criterion 2: the decision mailbox folder (PAM_MPA_DECISION_MAILBOX_DIR). Empty when not configured, in which
// case the decision mailbox is not polled. Assumption: the decision mailbox is optional so existing deployments are unchanged.
export function readMpaDecisionMailboxDirectory(env: Record<string, string | undefined> = process.env): string {
  return (env.PAM_MPA_DECISION_MAILBOX_DIR ?? '').trim();
}

export interface MpaMailboxPollResult {
  found: number;
  processed: number;
  failed: number;
}

// Reads the new *.json and *.eml messages of one mailbox folder (in name order) and hands each one to handle. A message is claimed
// by an atomic rename into "processing"; it is then moved to "processed" or, when it could not be read or handled, to "failed".
// Messages in "failed" are not retried. Files already claimed by another poll are skipped.
async function pollMailboxFolderOnce(
  inbox: string,
  handle: (raw: unknown) => Promise<unknown>
): Promise<MpaMailboxPollResult> {
  const processingDir = path.join(inbox, 'processing');
  const processedDir = path.join(inbox, 'processed');
  const failedDir = path.join(inbox, 'failed');
  fs.mkdirSync(processingDir, { recursive: true });
  fs.mkdirSync(processedDir, { recursive: true });
  fs.mkdirSync(failedDir, { recursive: true });
  const files = fs
    .readdirSync(inbox, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(json|eml)$/i.test(entry.name))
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
      // AB#PAM-10, criterion 1 (security): the size is checked before the file is read, so an oversized message is never
      // loaded into memory. It throws into the failure path below and is moved to "failed".
      if (fs.statSync(claimed).size > MAX_MAILBOX_MESSAGE_BYTES) throw new Error('MPA mailbox: the message is too large.');
      // AB#PAM-10, criterion 1: an .eml file is parsed (headers, body and attachments); a .json file is read as before.
      const raw: unknown = /\.eml$/i.test(name)
        ? parseEml(fs.readFileSync(claimed))
        : JSON.parse(fs.readFileSync(claimed, 'utf8'));
      await handle(raw);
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

// AB#ST-057, criterion 1: a PMS email is handled when it was stored (it has an email ID). An email that was processed must
// also have its payment request. An email that was ignored by intake (intake off, not addressed to intake, sender domain not
// allowed) is still stored and counts as handled. Anything else is a failure, so the message is moved to "failed".
function assertIntakeHandled(result: MpaIntakeResult): void {
  if (!Number.isInteger(result.emailId) || result.emailId < 1) throw new Error('MPA mailbox: the email was not stored.');
  if (result.processed && (result.requestId === null || result.paymentRequestId === null)) {
    throw new Error('MPA mailbox: the payment request was not created.');
  }
}

// AB#ST-057, criterion 2 (BR-MPA-33): a decision reply is handled when it was decided, answered as already submitted, or
// ignored by the rules (ignored replies change nothing). A decided reply must carry its action and Request ID.
function assertDecisionHandled(result: DecisionEmailResult): void {
  if (result.outcome === 'ignored') return;
  if (result.paymentRequestId === null) throw new Error('MPA mailbox: the decision reply has no payment request.');
  if (result.outcome === 'decided' && result.action === null) throw new Error('MPA mailbox: the decision was not recorded.');
}

// AB#ST-053, criterion 1 (TR-JOB-06): one poll of the mailbox folder reads the new PMS payment request emails. Each new
// message file is handed to processMpaIntakeMessage, which stores every email it is given (PAM_EMAIL_RECEIVED) and creates
// the payment request (FR-MPA-01). A message is marked processed only when the intake result shows it was handled.
export async function pollMpaMailboxOnce(
  dbPath: string,
  settings: MpaMailboxSettings,
  env: Record<string, string | undefined> = process.env
): Promise<MpaMailboxPollResult> {
  return pollMailboxFolderOnce(settings.directory, async (raw) => {
    assertIntakeHandled(await processMpaIntakeMessage(dbPath, raw, env));
  });
}

// AB#ST-057, criterion 2 (TR-INT-03, BR-MPA-33): one poll of the decision mailbox folder reads the new decision reply emails.
// Each message is handed to processMpaDecisionEmail, which parses it and records the decision with source "Email". Ignored
// replies (for example an unknown request or a Decision Key mismatch) are not failures: the message is moved to "processed".
export async function pollMpaDecisionMailboxOnce(
  dbPath: string,
  directory: string,
  env: Record<string, string | undefined> = process.env
): Promise<MpaMailboxPollResult> {
  return pollMailboxFolderOnce(directory, async (raw) => {
    assertDecisionHandled(await processMpaDecisionEmail(dbPath, raw, env));
  });
}

// AB#ST-019, criterion 1: runs the task immediately and then on a fixed cadence of intervalMs, so a new poll starts at
// most intervalMs after the previous one started, even when a poll is slow. A tick does not wait for the previous poll
// to finish; duplicate processing is prevented by the file claim in pollMailboxFolderOnce.
export function runMpaMailboxListener(task: () => Promise<unknown>, intervalMs: number): void {
  const run = () => {
    void task().catch(() => undefined);
  };
  run();
  setInterval(run, intervalMs);
}
