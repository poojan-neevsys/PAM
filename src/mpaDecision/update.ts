import { DatabaseSync } from 'node:sqlite';
import { smtpMailer } from '../mailer';
import type { Mailer, OutgoingEmail } from '../mailer';
import { ContactStore } from '../contactStore';
import { ensureMpaIntakeSchema, parseMpaRequestDetails, rerouteMpaPaymentRequest, storeRequestDetails, storeRequestedAmount, withRequestChanges } from '../mpaIntake';
import { parseAssignedEmails } from '../mpaRouting';
import { VALUE_REQUIRED_MESSAGE, isReturnOfFundsRequestReason, validateUpdateRequestValues } from '../paymentRequestAlerts';
import type { UpdateRequestValues } from '../paymentRequestAlerts';
import { DECISION_SOURCE_IN_APP, MpaDecisionActor, REQUEST_ID_PATTERN, readRequestActionFacts, requestActionAllowed } from './actions';
import { decisionNoteValue, decisionOutboxPayload, loadDecisionRequest, retryPendingDecisionEmails } from './outbox';
import { parseReturnOfFundsResponse, prepareReturnOfFundsEmail, recordReturnOfFunds } from './returnOfFunds';

// ST-028 (PERM-17, PERM-18), criteria 1-2: the request actions that are not decisions. Confirm Return of Funds is
// recorded in the request history; Update Request stores the amount and detail fields; Update Routing re-routes the
// request. Each one checks the request state on the server inside its transaction, before any write.
export type RequestUpdateAction = 'Confirm Return of Funds' | 'Update Request' | 'Update Routing';

const REQUEST_UPDATE_ACTIONS: readonly string[] = ['Confirm Return of Funds', 'Update Request', 'Update Routing'];

// The request must be on one of the actor's grants (the same scope as the Payment Request Detail), except for Confirm
// Return of Funds (anyRequest): AB#PAM-14, G-PRD-35 (D-002) lets any payment approval group member confirm on any open
// request. Returns its database ID and its recorded decision.
function findVisibleRequest(
  dbPath: string,
  requestRef: string,
  actorEmail: string,
  anyRequest: boolean
): { id: number; decision: string } {
  const store = new ContactStore(dbPath);
  let visibleRow: { decision: string } | undefined;
  try {
    const rows = anyRequest ? store.listAllPaymentRequestQueue() : store.listPaymentRequestQueue(actorEmail);
    visibleRow = rows.find((r) => r.requestNumber === requestRef);
  } finally {
    store.close();
  }
  if (!visibleRow) throw new Error('Payment request not found.');
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    return { id: loadDecisionRequest(db, requestRef).id, decision: visibleRow.decision };
  } finally {
    db.close();
  }
}

// AB#ST-028, PERM-17: true when the actor's email is one of the request's owners (ASSIGNED_EMAILS, semicolon list).
function isRequestOwner(db: DatabaseSync, requestId: number, actorEmail: string): boolean {
  const row = db
    .prepare("SELECT COALESCE(ASSIGNED_EMAILS, '') AS assigned FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?")
    .get(requestId) as unknown as { assigned: string } | undefined;
  if (!row) return false;
  const actor = actorEmail.trim().toLowerCase();
  return actor !== '' && parseAssignedEmails(row.assigned).some((owner) => owner.toLowerCase() === actor);
}

// AB#ST-019, criterion 1 (FR-MPA-10, owners only): true when the signed-in user is one of the request's owners. Used by the
// Confirm Cancellation pop-up route (GET and POST), so the owner rule is enforced on the server, not only in the UI.
export function isPaymentRequestOwner(dbPath: string, requestRef: string, actorEmail: string): boolean {
  if (typeof requestRef !== 'string' || !REQUEST_ID_PATTERN.test(requestRef)) return false;
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    const row = db
      .prepare('SELECT ID AS id FROM PAM_WF_PAYMENT_REQUEST WHERE REQUEST_REF = ? ORDER BY ID LIMIT 1')
      .get(requestRef) as unknown as { id: number } | undefined;
    return row !== undefined && isRequestOwner(db, row.id, actorEmail);
  } finally {
    db.close();
  }
}

// AB#ST-014, criterion 5: amounts are compared as numbers ("$", thousands commas and the stored form are ignored).
// A stored empty amount is never the same as a submitted one.
function isSameRequestedAmount(stored: string, submitted: string): boolean {
  if (stored.trim() === '') return false;
  const toNumber = (v: string): number => Number(v.trim().replace(/^\$/, '').replace(/,/g, ''));
  return toNumber(stored) === toNumber(submitted);
}

export async function recordPaymentRequestUpdate(
  dbPath: string,
  requestRef: string,
  action: string,
  actor: MpaDecisionActor,
  raw: unknown,
  env: Record<string, string | undefined> = process.env,
  mailer: Mailer = smtpMailer,
  now: Date = new Date()
): Promise<void> {
  if (typeof requestRef !== 'string' || !REQUEST_ID_PATTERN.test(requestRef)) throw new Error('Invalid payment request.');
  if (!REQUEST_UPDATE_ACTIONS.includes(action)) throw new Error('Invalid action.');
  const requestAction = action as RequestUpdateAction;
  const user = String(actor.name).trim();
  const actorEmail = String(actor.email).trim();
  if (user === '' || user.length > 254 || actorEmail === '') throw new Error('Decision user is required.');
  const nowIso = now.toISOString();

  const { id: requestId, decision } = findVisibleRequest(dbPath, requestRef, actorEmail, requestAction === 'Confirm Return of Funds');
  // ST-028 AC1-AC3: the group is checked by the route; the request state is checked here, before any write.
  // AB#PAM-14, G-PRD-35 (D-002): any user in the payment approval group may confirm; the owners-only rule is removed.
  // AB#ST-020, criterion 6 (BR-MPA-22, BR-MPA-24): Confirm Return of Funds is refused unless the stored Request Reason
  // is the Return of Funds reason, so a request POSTed for another reason is never changed. The check runs on the
  // stored value, here and inside the transaction, before any write.
  const guard = (db: DatabaseSync, id: number): void => {
    const facts = readRequestActionFacts(db, id, decision, now.getTime());
    if (!requestActionAllowed(requestAction, facts)) {
      throw new Error('Action not allowed.');
    }
    if (requestAction === 'Confirm Return of Funds') {
      if (!isReturnOfFundsRequestReason(facts.requestReason)) throw new Error('Action not allowed.');
    }
  };

  // ST-028 AC1-AC4: the state is refused before the body is parsed or any email is prepared.
  const precheck = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(precheck);
    guard(precheck, requestId);
  } finally {
    precheck.close();
  }

  if (requestAction === 'Update Routing') {
    // ST-028 (PERM-18): the re-route (ST-008) runs the guard inside its own transaction.
    await rerouteMpaPaymentRequest(dbPath, requestId, raw, env, mailer, user, guard);
    return;
  }

  // AB#ST-020, criteria 3, 6 (FR-MPA-11, BR-MPA-24, BR-MPA-25): Confirm Return of Funds needs one of the two responses.
  // The PMS email is prepared before any write, so a refused email changes nothing.
  let response = '';
  // AB#PAM-11, criterion 5: the optional decision note of the Return of Funds (trimmed; refused when too long).
  let returnNote = '';
  let returnEmail: { email: OutgoingEmail; testMode: boolean } | undefined;
  if (requestAction === 'Confirm Return of Funds') {
    response = parseReturnOfFundsResponse(raw);
    const noteRaw = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).decisionNote : undefined;
    returnNote = decisionNoteValue(typeof noteRaw === 'string' ? noteRaw : '');
    // Opening the store creates the PAM email tables (outbox and log) when they are missing.
    new ContactStore(dbPath).close();
    returnEmail = prepareReturnOfFundsEmail(dbPath, requestRef, response, user, nowIso, env);
  }
  // AB#ST-014, criteria 2-4 (VAL-01 to VAL-03): the Update Request values are validated on the server for every caller
  // (the pop-up and the actions route), before any write. Malformed input is refused, never stored.
  let updateValues: UpdateRequestValues | undefined;
  if (requestAction === 'Update Request') {
    const field = (key: string): string => {
      const v = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>)[key] : undefined;
      return typeof v === 'string' ? v.trim() : '';
    };
    const { errors, values } = validateUpdateRequestValues({
      requestReason: field('requestReason'),
      otherDetail: field('otherDetail'),
      requestedAmount: field('requestedAmount'),
    });
    if (Object.keys(errors).length > 0) {
      throw new Error(Object.values(errors).includes(VALUE_REQUIRED_MESSAGE) ? 'A value is required.' : 'Invalid intake message.');
    }
    updateValues = values;
  }
  let outboxRowId: number | undefined;
  const db = new DatabaseSync(dbPath);
  try {
    db.exec('BEGIN');
    try {
      guard(db, requestId);
      if (requestAction === 'Update Request' && updateValues) {
        // ST-028 (PERM-18), criterion 2: the requested amount and detail fields are stored with their history.
        // AB#ST-014, criterion 5: each changed field gets its own history event (withRequestChanges).
        const amount = updateValues.requestedAmount;
        const details = { ...parseMpaRequestDetails(raw), requestReason: updateValues.requestReason, otherDetail: updateValues.otherDetail };
        withRequestChanges(db, requestId, user, nowIso, () => {
          // AB#ST-014, criterion 5: the same amount typed in another format (for example "$1,000.25" for "1000.25") is not
          // a change, so it is not written and not logged.
          const stored =
            (db
              .prepare("SELECT COALESCE(REQUESTED_AMOUNT, '') AS amount FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?")
              .get(requestId) as unknown as { amount: string } | undefined)?.amount ?? '';
          if (!isSameRequestedAmount(stored, amount)) storeRequestedAmount(db, requestId, amount);
          storeRequestDetails(db, requestId, details);
        });
      } else {
        // ST-028 (PERM-17), criterion 1: Confirm Return of Funds is recorded as a history event with its user and time.
        db.prepare(
          'INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR, FIELD, OLD_VALUE, NEW_VALUE) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(requestId, 'Action Taken', nowIso, user, 'Action', '', requestAction);
        // AB#ST-029, criterion 3: the request becomes Return of Funds (terminal, Archive) in the same transaction.
        recordReturnOfFunds(db, requestId, requestRef, user, nowIso, DECISION_SOURCE_IN_APP, response, returnNote);
        if (returnEmail) {
          // AB#ST-020, criterion 6: the email is queued in the same transaction as the status change.
          const queued = db
            .prepare("INSERT INTO pam_email_outbox (payload, state, created_at) VALUES (?, 'pending', ?)")
            .run(
              JSON.stringify(decisionOutboxPayload(requestId, requestRef, returnEmail.email, returnEmail.testMode, nowIso, user)),
              nowIso
            );
          outboxRowId = Number(queued.lastInsertRowid);
        }
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  } finally {
    db.close();
  }

  // AB#ST-020, criterion 6: after the commit the email is sent (earlier pending emails are retried too). A send that
  // fails stays in the outbox and is retried; the response is then reported as not completed.
  if (outboxRowId !== undefined) {
    await retryPendingDecisionEmails(dbPath, mailer, env);
    const check = new DatabaseSync(dbPath);
    let stillPending = false;
    try {
      stillPending = check.prepare('SELECT 1 AS x FROM pam_email_outbox WHERE id = ?').get(outboxRowId) !== undefined;
    } finally {
      check.close();
    }
    if (stillPending) {
      throw new Error('The decision was saved, but the email to PMS could not be sent. It will be retried.');
    }
  }
}
