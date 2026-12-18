import { DatabaseSync } from 'node:sqlite';
import { smtpMailer } from '../mailer';
import type { Mailer, OutgoingEmail } from '../mailer';
import { ensureMpaIntakeSchema, extractAddress, htmlBodyToText, parseMpaIntakeMessage, readMpaIntakeSettings, recordPaymentRequestReply, senderDomain } from '../mpaIntake';
import { DECISION_KEY_LABEL, mailTargets, readMpaRoutingSettings } from '../mpaRouting';
import { isDecidedRequest } from '../paymentRequestAlerts';
import { DECISION_SOURCE_EMAIL, DECISION_SOURCE_IN_APP, MpaDecisionAction, isSqliteLockConflict } from './actions';
import { recordPaymentRequestDecision } from './decide';

// AB#ST-022, criteria 1-6 (FR-MPA-13, PF-03, BR-MPA-32, BR-MPA-33, N-02, N-05): processing of a decision email reply.
// Decision words, Request ID and Decision Key are read from the email (BR-MPA-33). The reply is accepted only when the
// intake switch is on, the sender domain is allowed and the Decision Key matches the request; anything else is ignored
// and changes nothing. The first valid decision wins: a later one gets the "A Decision Has Already Been Submitted"
// email (N-05) and changes nothing.
export const EMAIL_REJECTION_REASON = 'Decision via email';

export const DECISION_ALREADY_SUBMITTED_SUBJECT = 'A Decision Has Already Been Submitted';

// BR-MPA-33: the Decision Key label in the body (DECISION_KEY_LABEL, mpaRouting.ts); the key is the 36 characters after it.
const DECISION_KEY_LENGTH = 36;

const PAYMENT_REQUEST_LABEL = 'Payment Request';

export interface ParsedDecisionEmail {
  action: MpaDecisionAction;
  // Request ID found after "Payment Request" in the subject; '' when none is found.
  requestRef: string;
  // The 36 characters after the Decision Key label; '' when the label is missing.
  decisionKey: string;
}

// AB#ST-022, criterion 2 (BR-MPA-33): decision = Approved if the subject contains "Approved", else Rejected if it contains
// "Rejected", else Cancelled. The Request ID is read from the subject after "Payment Request".
export function parseDecisionEmail(subject: string, body: string): ParsedDecisionEmail {
  const action: MpaDecisionAction = subject.includes('Approved')
    ? 'Approve'
    : subject.includes('Rejected')
      ? 'Reject'
      : 'Cancel';
  const labelAt = subject.indexOf(PAYMENT_REQUEST_LABEL);
  const afterLabel = labelAt < 0 ? '' : subject.slice(labelAt + PAYMENT_REQUEST_LABEL.length);
  const idMatch = afterLabel.match(/PA-\d{8}-\d{8}/);
  const keyAt = body.indexOf(DECISION_KEY_LABEL);
  const decisionKey =
    keyAt < 0 ? '' : body.slice(keyAt + DECISION_KEY_LABEL.length, keyAt + DECISION_KEY_LABEL.length + DECISION_KEY_LENGTH);
  return { action, requestRef: idMatch ? idMatch[0] : '', decisionKey };
}

// AB#PAM-10, criterion 3: why a decision email was ignored (refused). Set only when outcome is 'ignored'.
export type DecisionRefusalReason =
  | 'intake-off'
  | 'sender-domain-not-allowed'
  | 'no-request-id'
  | 'unknown-request'
  | 'decision-key-mismatch'
  | 'request-not-visible'
  | 'action-not-allowed'
  | 'value-required';

export interface DecisionEmailResult {
  // decided: the decision was recorded; already-submitted: N-05 was sent; ignored: nothing changed.
  outcome: 'decided' | 'already-submitted' | 'ignored';
  paymentRequestId: string | null;
  action: MpaDecisionAction | null;
  refusal?: DecisionRefusalReason;
}

// AB#ST-022, criterion 2 (N-05): "A Decision Has Already Been Submitted", sent to the sender of the second decision.
// Built before any write, so a missing setting changes nothing. The test-mode routing (AB#ST-026) is applied here.
function buildAlreadySubmittedEmail(requestRef: string, sender: string, env: Record<string, string | undefined>): OutgoingEmail {
  const settings = readMpaRoutingSettings(env);
  if (settings.noReplyAddress === '') throw new Error('MPA no-reply address is not configured.');
  if (settings.supportMailbox === '') throw new Error('PAM support mailbox is not configured.');
  const text = [
    'Hello,',
    '',
    `A decision has already been submitted for ${requestRef}.`,
    'Please note that only the first valid decision will be recorded, and any additional submissions have been disregarded.',
    `If you have any questions, please contact ${settings.supportMailbox}.`,
    '',
    'Thank you,',
    'PAM Support Team',
  ].join('\n');
  return {
    from: { name: 'No Reply', email: settings.noReplyAddress },
    to: mailTargets([sender], settings),
    cc: [],
    bcc: [],
    subject: DECISION_ALREADY_SUBMITTED_SUBJECT,
    text,
    attachments: [],
    // AB#ST-060, criterion 1: MPA email (test mode from pam.mpa.testMode).
    emailType: 'mpa',
  };
}

// AB#ST-022, criterion 2 (AC4, N-05): sends "A Decision Has Already Been Submitted" to the person who made a decision in PAM
// on a request that is already decided. Email decisions are answered by processMpaDecisionEmail, so nothing is sent here
// for them (no duplicate).
export async function notifyAlreadySubmitted(
  requestRef: string,
  actorEmail: string,
  env: Record<string, string | undefined>,
  mailer: Mailer,
  source: string
): Promise<void> {
  if (source !== DECISION_SOURCE_IN_APP) return;
  await mailer(buildAlreadySubmittedEmail(requestRef, actorEmail, env));
}

// True when the stored status of the request is a decided status (Approved, Rejected, Cancelled, Return of Funds).
function isStoredRequestDecided(dbPath: string, requestRef: string): boolean {
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    const row = db
      .prepare("SELECT COALESCE(STATUS, '') AS status FROM PAM_WF_PAYMENT_REQUEST WHERE REQUEST_REF = ? ORDER BY ID LIMIT 1")
      .get(requestRef) as unknown as { status: string } | undefined;
    return row !== undefined && isDecidedRequest({ status: row.status, decision: '' });
  } finally {
    db.close();
  }
}

// AB#ST-022, criteria 1-6 (FR-MPA-13, BR-MPA-32, BR-MPA-33): handles one decision email. Ignored emails (intake off, sender
// domain not allowed, no Request ID, unknown request, Decision Key mismatch, or a request the sender cannot decide) change
// nothing and send nothing. A valid decision on a decided request is stored as an email reply to the request and answered
// with N-05. Otherwise the decision is recorded with source "Email" through recordPaymentRequestDecision, which sends the
// decision email to PMS for Approve and Reject and sends nothing for Cancel.
export async function processMpaDecisionEmail(
  dbPath: string,
  raw: unknown,
  env: Record<string, string | undefined> = process.env,
  mailer: Mailer = smtpMailer,
  now: Date = new Date()
): Promise<DecisionEmailResult> {
  // AB#PAM-10, criterion 3: each ignored result carries the reason it was refused.
  const ignoredFor = (refusal: DecisionRefusalReason): DecisionEmailResult => ({
    outcome: 'ignored',
    paymentRequestId: null,
    action: null,
    refusal,
  });
  const email = parseMpaIntakeMessage(raw);
  // AB#ST-022, criterion 1 (BR-MPA-33): the intake switch and the allowed sender domain are checked before anything is read.
  const intake = readMpaIntakeSettings(env);
  if (!intake.processing) return ignoredFor('intake-off');
  const domain = senderDomain(email.from);
  if (domain === null || !intake.allowedSenderDomains.includes(domain)) return ignoredFor('sender-domain-not-allowed');

  const body = email.textBody.trim() !== '' ? email.textBody : htmlBodyToText(email.htmlBody);
  const parsed = parseDecisionEmail(email.subject, body);
  if (parsed.requestRef === '') return ignoredFor('no-request-id');
  const sender = extractAddress(email.from);

  // AB#ST-022, criteria 1-2: the Decision Key must match the request. A decided request gets N-05 (BR-MPA-32).
  let notice: OutgoingEmail | null = null;
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    const row = db
      .prepare(
        `SELECT ID AS id, COALESCE(DECISION_KEY, '') AS decisionKey, COALESCE(STATUS, '') AS status
         FROM PAM_WF_PAYMENT_REQUEST WHERE REQUEST_REF = ? ORDER BY ID LIMIT 1`
      )
      .get(parsed.requestRef) as unknown as { id: number; decisionKey: string; status: string } | undefined;
    if (!row) return ignoredFor('unknown-request');
    if (row.decisionKey === '' || parsed.decisionKey !== row.decisionKey) return ignoredFor('decision-key-mismatch');
    if (isDecidedRequest({ status: row.status, decision: '' })) {
      // N-05 is built before the reply is stored, so a missing setting changes nothing.
      notice = buildAlreadySubmittedEmail(parsed.requestRef, sender, env);
      // AB#ST-022, criterion 2 (AC4): the reply record is history only. A lock conflict here does not stop N-05, because
      // the request is already decided and the decision itself is not changed.
      try {
        db.exec('BEGIN');
        try {
          recordPaymentRequestReply(db, row.id, email, now);
          db.exec('COMMIT');
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      } catch (err) {
        if (!isSqliteLockConflict(err)) throw err;
      }
    }
  } finally {
    db.close();
  }
  if (notice) {
    await mailer(notice);
    return { outcome: 'already-submitted', paymentRequestId: parsed.requestRef, action: null };
  }

  // AB#ST-022, criterion 3 (AC5): source "Email". The same checks as a decision in PAM apply (state, transaction, email to PMS).
  try {
    await recordPaymentRequestDecision(
      dbPath,
      parsed.requestRef,
      parsed.action,
      { name: sender, email: sender },
      env,
      mailer,
      now,
      DECISION_SOURCE_EMAIL
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    const refusal: DecisionRefusalReason | undefined =
      message === 'Payment request not found.'
        ? 'request-not-visible'
        : message === 'Action not allowed.'
          ? 'action-not-allowed'
          : message === 'A value is required.'
            ? 'value-required'
            : undefined;
    // AB#ST-022, criterion 2 (AC4, BR-MPA-32): after a refusal or a lock conflict from a parallel decision, the stored
    // state is re-read. A decided request gets N-05 (nothing changes); other refusals are ignored.
    if (refusal !== undefined || isSqliteLockConflict(err)) {
      if (isStoredRequestDecided(dbPath, parsed.requestRef)) {
        await mailer(buildAlreadySubmittedEmail(parsed.requestRef, sender, env));
        return { outcome: 'already-submitted', paymentRequestId: parsed.requestRef, action: null };
      }
      if (refusal !== undefined) return ignoredFor(refusal);
    }
    throw err;
  }
  return { outcome: 'decided', paymentRequestId: parsed.requestRef, action: parsed.action };
}
