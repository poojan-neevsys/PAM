import { DatabaseSync } from 'node:sqlite';
import { ensureMpaIntakeSchema } from '../mpaIntake';

// AB#ST-018, criterion 4 (BAN-06, BR-MPA-23): the reason stored with the rejection (History event "Reason", written by
// recordPaymentRequestDecision). Returns '' when no reason is stored for the request.
export function readRequestRejectionReason(dbPath: string, requestRef: string): string {
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    const row = db
      .prepare(
        `SELECT h.NEW_VALUE AS reason
         FROM PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY h
         JOIN PAM_WF_PAYMENT_REQUEST r ON r.ID = h.REQUEST_ID
         WHERE r.REQUEST_REF = ? AND h.FIELD = 'Reason'
         ORDER BY h.ID DESC
         LIMIT 1`
      )
      .get(requestRef) as unknown as { reason: string } | undefined;
    return row?.reason ?? '';
  } finally {
    db.close();
  }
}

// AB#ST-065, criterion 6 (AC6): a decision made in PAM on a request that is already decided. The error keeps the message
// "Action not allowed." (other callers match on it) and carries alreadySubmitted, so the in-app routes can show
// "A Decision Has Already Been Submitted" to the user.
export function alreadySubmittedError(): Error {
  return Object.assign(new Error('Action not allowed.'), { alreadySubmitted: true });
}

// AB#ST-065, criterion 6: true when the error is the already-submitted refusal of alreadySubmittedError.
export function isAlreadySubmittedError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { alreadySubmitted?: unknown }).alreadySubmitted === true;
}

// AB#ST-016, criterion 3 (BAN-05): the user and time stored with the decision, read for the Approved banner. Empty
// strings when no decision is stored for the request.
export function readRequestDecisionStamp(dbPath: string, requestRef: string): { user: string; at: string } {
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    const row = db
      .prepare(
        "SELECT COALESCE(DECISION_USER, '') AS user, COALESCE(DECISION_AT, '') AS at FROM PAM_WF_PAYMENT_REQUEST WHERE REQUEST_REF = ? ORDER BY ID LIMIT 1"
      )
      .get(requestRef) as unknown as { user: string; at: string } | undefined;
    return row ? { user: row.user, at: row.at } : { user: '', at: '' };
  } finally {
    db.close();
  }
}
