import { DatabaseSync } from 'node:sqlite';
import { smtpMailer } from '../mailer';
import type { Mailer, OutgoingEmail } from '../mailer';
import { ContactStore } from '../contactStore';
import { ensureMpaIntakeSchema, extractAddress } from '../mpaIntake';
import { mailTargets, parseAssignedEmails, readMpaRoutingSettings, uniqueEmails } from '../mpaRouting';
import { assertStoredRequestStatus, validateRejectReason } from '../paymentRequestAlerts';
import { DECISION_SOURCES, DECISION_SOURCE_EMAIL, DECISION_SOURCE_IN_APP, DECISION_STATUS, MpaDecisionAction, MpaDecisionActor, MpaDecisionOutcome, REQUEST_ID_PATTERN, assertApproveValues, isRequestDecided, isRequestStatusDecidedOn, isSqliteLockConflict, readRequestActionFacts, requestActionAllowed } from './actions';
import { EMAIL_REJECTION_REASON, notifyAlreadySubmitted } from './emailDecision';
import { buildDecisionEmail, decisionNoteValue, decisionOutboxPayload, loadDecisionRequest, retryPendingDecisionEmails, storeDecisionSnapshot } from './outbox';
import { alreadySubmittedError } from './requestReads';

// Records a decision (Approve, Reject or Cancel) on a payment request and emails PMS for Approve and Reject.
// The actor is the signed-in user; the request must be on one of the actor's grants (the same scope as the Payment
// Request Detail), otherwise it is reported as not found. The status, source, decision user and time, the grant's PMS
// amounts, the history event, the Archive decision values and the decision email (outbox row) are committed together,
// before anything is sent. The email is then sent and logged on the request's Emails tab; if sending fails it stays in
// the outbox and is retried. Cancel is recorded the same way but queues no email (BR-MPA-28, ST-017 AC2).
export async function recordPaymentRequestDecision(
  dbPath: string,
  requestRef: string,
  action: string,
  actor: MpaDecisionActor,
  env: Record<string, string | undefined> = process.env,
  mailer: Mailer = smtpMailer,
  now: Date = new Date(),
  source: string = DECISION_SOURCE_IN_APP,
  reason: string = '',
  // AB#PAM-11, criterion 5: the Decision Note entered with Approve, Reject or Confirm Return of Funds ('' when none).
  note: string = ''
): Promise<MpaDecisionOutcome> {
  // AB#ST-030, criterion 2 (BR-MPA-29): the source is "In App" for decisions made in PAM, "Email" for email replies.
  if (!DECISION_SOURCES.includes(source)) throw new Error('Invalid decision source.');
  if (typeof requestRef !== 'string' || !REQUEST_ID_PATTERN.test(requestRef)) throw new Error('Invalid payment request.');
  if (!Object.prototype.hasOwnProperty.call(DECISION_STATUS, action)) throw new Error('Invalid decision.');
  const decision = action as MpaDecisionAction;
  // AB#ST-018, criterion 2 (BR-MPA-23, VAL-04): an in-app Reject needs a Reason for Rejection of 8 to 255 characters. It is
  // checked here, before any read or write. An email reply uses the fixed reason "Decision via email" instead.
  const rejectionReason = reason.trim();
  // AB#PAM-11, criterion 5: the decision note of this decision (the text entered with it); refused when too long.
  const decisionNote = decisionNoteValue(note);
  if (decision === 'Reject' && source === DECISION_SOURCE_IN_APP && validateRejectReason(rejectionReason) !== undefined) {
    throw new Error('Invalid rejection reason.');
  }
  const user = String(actor.name).trim();
  const actorEmail = String(actor.email).trim();
  if (user === '' || user.length > 254 || actorEmail === '') throw new Error('Decision user is required.');
  const routingSettings = readMpaRoutingSettings(env);
  // AB#ST-029, criterion 1: the decision status is one of the stored statuses.
  const status = assertStoredRequestStatus(DECISION_STATUS[decision]);
  const nowIso = now.toISOString();
  const decisionDate = nowIso.slice(0, 10);

  // Opening the store creates the PAM email tables (outbox and log) when they are missing.
  const store = new ContactStore(dbPath);
  const db = new DatabaseSync(dbPath);
  let outboxId: number | undefined;
  let outcome: MpaDecisionOutcome = { status, source, recipients: [], cc: [] };
  try {
    // ST-017 (authorization): only a request on one of the actor's grants can be decided. Other requests are reported as
    // not found, so their existence is not revealed.
    // AB#PAM-14, G-PRD-35 (D-002), AC6-AC7: Cancel is open to the payment approval group on any request (the group is
    // checked by the route), so it is not limited to the actor's grants.
    const candidateRows = decision === 'Cancel' ? store.listAllPaymentRequestQueue() : store.listPaymentRequestQueue(actorEmail);
    const visibleRow = candidateRows.find((r) => r.requestNumber === requestRef);
    if (!visibleRow) throw new Error('Payment request not found.');
    ensureMpaIntakeSchema(db);
    const row = loadDecisionRequest(db, requestRef);
    const requestId = row.id;
    let email: OutgoingEmail | undefined;
    // ST-028 AC1-AC4 (PERM-17 to PERM-19): the request state is refused before any email is prepared, so a refused
    // decision is always reported as not allowed (the same check runs again inside the transaction below).
    const precheckFacts = readRequestActionFacts(db, requestId, visibleRow.decision, now.getTime());
    if (!requestActionAllowed(decision, precheckFacts)) {
      // AB#ST-022, criterion 2 (AC4, BR-MPA-32): a later decision made in PAM on a decided request gets N-05.
      // AB#ST-065, criterion 6: the in-app caller is also told "already submitted" (alreadySubmittedError).
      if (isRequestDecided(precheckFacts)) {
        await notifyAlreadySubmitted(requestRef, actorEmail, env, mailer, source);
        throw alreadySubmittedError();
      }
      throw new Error('Action not allowed.');
    }
    // AB#ST-016, criterion 1 (BR-MPA-22): an Approve with an invalid stored value is refused before any email is prepared.
    if (decision === 'Approve') assertApproveValues(db, requestId);

    if (decision !== 'Cancel') {
      // ST-017 AC1 / N-04: the PMS requester is the original sender of the PMS email.
      const requester = extractAddress(row.fromAddress);
      if (requester === '') throw new Error('PMS requester address is missing.');
      // The email is refused before the status changes when the no-reply address is not configured.
      if (routingSettings.noReplyAddress === '') throw new Error('MPA no-reply address is not configured.');
      // ST-017 AC1 / N-04 / BR-MPA-28: To = the PMS requester, CC = every owner.
      // The real recipients are queued unchanged; the test-mode routing (AB#ST-026, criterion 1, FR-MPA-16) is applied
      // immediately before each send in sendOutboxEntry, so an older queued email never reaches real addresses.
      // mailTargets is still checked here so a decision is refused when test mode has no test list.
      const recipients = mailTargets([requester], routingSettings);
      // ST-017 AC1 (N-04): every owner is copied, even when an owner address is also the requester (To).
      const owners = uniqueEmails(parseAssignedEmails(row.assigned));
      email = buildDecisionEmail(
        requestRef,
        (row.documentNumber ?? '').trim(),
        status,
        user,
        decisionDate,
        row,
        uniqueEmails([requester]),
        owners,
        routingSettings
      );
      // AB#ST-026, criterion 1: the outcome shows what this decision sends now (no owner copies in test mode).
      outcome = { status, source, recipients, cc: routingSettings.testMode ? [] : owners };
    }

    // ST-017 AC1 / BR-MPA-28: the decision is stored with its source, user, time and PMS amounts, and its history event.
    // The decision email is queued in the same transaction, so a saved decision always has its email in the outbox.
    let outboxRowId: number | undefined;
    let decidedMeanwhile = false;
    // AB#ST-022, criterion 2 (AC4): after a lock conflict (busy, or a failed read-to-write upgrade) the request is re-read.
    // When a parallel decision has decided it, the sender of this decision gets N-05 (in PAM) and nothing is written.
    const answerIfDecidedMeanwhile = async (err: unknown): Promise<void> => {
      if (isSqliteLockConflict(err) && isRequestStatusDecidedOn(db, requestId)) decidedMeanwhile = true;
      if (decidedMeanwhile) await notifyAlreadySubmitted(requestRef, actorEmail, env, mailer, source);
    };
    try {
      db.exec('BEGIN');
    } catch (err) {
      await answerIfDecidedMeanwhile(err);
      if (decidedMeanwhile) throw alreadySubmittedError();
      throw err;
    }
    try {
      // ST-028 (PERM-17 to PERM-19), criteria 1-4: the state is checked on the server inside the transaction, before any
      // write. A refused action changes nothing and is rolled back.
      const facts = readRequestActionFacts(db, requestId, visibleRow.decision, now.getTime());
      if (!requestActionAllowed(decision, facts)) {
        decidedMeanwhile = isRequestDecided(facts);
        throw decidedMeanwhile ? alreadySubmittedError() : new Error('Action not allowed.');
      }
      // AB#ST-016, criterion 1 (BR-MPA-22): checked again inside the transaction, before any write.
      if (decision === 'Approve') assertApproveValues(db, requestId);
      const previous = (db.prepare('SELECT COALESCE(STATUS, \'\') AS status FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?').get(requestId) as unknown as { status: string } | undefined)?.status ?? '';
      // AB#ST-030, criteria 1-2: decision snapshot (PMS totals) and source, written in the same transaction.
      // AB#ST-029, criterion 1: the decision, its user and time are stored on PAM_WF_PAYMENT_REQUEST (one table for the queue,
      // Home, Detail and decision).
      storeDecisionSnapshot(db, requestId, status, source, user, nowIso, row.documentNumber ?? '', decisionNote);
      db.prepare(
        'INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR, FIELD, OLD_VALUE, NEW_VALUE) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(requestId, 'Request Changed', nowIso, user, 'Status', previous, status);
      // AB#ST-022, criterion 3 (AC5): a rejection made by email records the reason "Decision via email".
      // AB#ST-018, criterion 4 (BR-MPA-23): an in-app rejection records its Reason for Rejection the same way (banner and history).
      // AB#ST-019, criterion 3 (BR-MPA-23, BAN-07): an in-app cancellation records its Reason for Cancellation the same way;
      // a cancellation made by email records "Decision via email". A Cancel without a reason (no reason given to this
      // function) writes no Reason event, as before.
      const recordsReason =
        decision === 'Reject' || (decision === 'Cancel' && (source === DECISION_SOURCE_EMAIL || rejectionReason !== ''));
      if (recordsReason) {
        db.prepare(
          'INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR, FIELD, OLD_VALUE, NEW_VALUE) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(
          requestId,
          'Request Changed',
          nowIso,
          user,
          'Reason',
          '',
          source === DECISION_SOURCE_EMAIL ? EMAIL_REJECTION_REASON : rejectionReason
        );
      }
      // AB#PAM-11, criterion 5: the decision note of this decision is shown in the History tab (Approve, Reject, Cancel).
      if (decisionNote !== '') {
        db.prepare(
          'INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR, FIELD, OLD_VALUE, NEW_VALUE) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(requestId, 'Request Changed', nowIso, user, 'Decision Note', '', decisionNote);
      }
      if (email) {
        const queued = db
          .prepare("INSERT INTO pam_email_outbox (payload, state, created_at) VALUES (?, 'pending', ?)")
          .run(JSON.stringify(decisionOutboxPayload(requestId, requestRef, email, routingSettings.testMode, nowIso, user)), nowIso);
        outboxRowId = Number(queued.lastInsertRowid);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      // AB#ST-022, criterion 2 (AC4): the request was decided by a parallel decision after the pre-check.
      await answerIfDecidedMeanwhile(err);
      if (decidedMeanwhile) throw alreadySubmittedError();
      throw err;
    }
    outboxId = outboxRowId;
  } finally {
    db.close();
    store.close();
  }

  // Cancel: no email to PMS (BR-MPA-28, ST-017 AC2).
  if (outboxId === undefined) return outcome;

  // ST-017 AC1: send the decision email now (and retry any earlier ones). Logging happens after each send.
  await retryPendingDecisionEmails(dbPath, mailer, env);
  const check = new DatabaseSync(dbPath);
  let stillPending = true;
  try {
    stillPending = check.prepare('SELECT 1 AS x FROM pam_email_outbox WHERE id = ?').get(outboxId) !== undefined;
  } catch (err) {
    // The decision is already committed, so a lock conflict here must not look like a refused decision. Its email
    // state is unknown; it is reported as pending and the outbox retries it.
    if (!isSqliteLockConflict(err)) throw err;
  } finally {
    check.close();
  }
  if (stillPending) {
    throw new Error('The decision was saved, but the email to PMS could not be sent. It will be retried.');
  }
  return outcome;
}

// AB#ST-030, criterion 2 (BR-MPA-29): a decision made from an email reply is stored with source "Email". The same
// checks, transaction and decision email as a decision made in PAM apply. Not shown on screen.
// Records a decision that came in as an email reply. Called by processMpaDecisionEmail after the sender, intake and key
// checks have passed.
export async function recordEmailReplyDecision(
  dbPath: string,
  requestRef: string,
  action: string,
  actor: MpaDecisionActor,
  env: Record<string, string | undefined> = process.env,
  mailer: Mailer = smtpMailer,
  now: Date = new Date()
): Promise<MpaDecisionOutcome> {
  return recordPaymentRequestDecision(dbPath, requestRef, action, actor, env, mailer, now, DECISION_SOURCE_EMAIL);
}
