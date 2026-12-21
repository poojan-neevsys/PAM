import { DatabaseSync } from 'node:sqlite';
import { isDecidedRequest, isReturnOfFundsRequestReason, validateUpdateRequestValues } from '../paymentRequestAlerts';

// ST-017 (FR-MPA-08, BR-MPA-28, N-04): a decision on a payment request is saved and, for Approve and Reject, emailed
// to PMS: To = the PMS requester (original sender), CC = all owners. Cancel sends no email to PMS.

export type MpaDecisionAction = 'Approve' | 'Reject' | 'Cancel';

// Status stored for each decision (Approve -> Approved, Reject -> Rejected, Cancel -> Cancelled).
export const DECISION_STATUS: Record<MpaDecisionAction, string> = {
  Approve: 'Approved',
  Reject: 'Rejected',
  Cancel: 'Cancelled',
};

// ST-017 AC1: decision source stored with every decision made in PAM.
export const DECISION_SOURCE_IN_APP = 'In App';

// AB#ST-030, criterion 2 (BR-MPA-29): decision source for a decision made from an email reply. Stored only; not shown on screen.
export const DECISION_SOURCE_EMAIL = 'Email';

export const DECISION_SOURCES: readonly string[] = [DECISION_SOURCE_IN_APP, DECISION_SOURCE_EMAIL];

// Request ID of a payment request (PA-NNNNNNNN-YYYYMMDD, BR-MPA-66).
export const REQUEST_ID_PATTERN = /^PA-\d{8}-\d{8}$/;

// ST-028 (PERM-17 to PERM-19), criteria 1-4: the request actions and the request state they need. The server checks
// both the group (FEATURE_MPA, in server.ts) and this state for every action, so a hidden button is not the only guard.
export type RequestActionName =
  | 'Approve'
  | 'Reject'
  | 'Confirm Return of Funds'
  | 'Update Request'
  | 'Update Routing'
  | 'Cancel';

export interface RequestActionFacts {
  // Stored STATUS (PAM_WF_PAYMENT_REQUEST.STATUS).
  status: string;
  // Recorded decision (the decided status of PAM_WF_PAYMENT_REQUEST); non-empty when the request is decided.
  decision: string;
  requestReason: string;
  requestedAmount: string;
  // DUE_AT of the request; an unparseable value means no due time is known (the request is not overdue).
  dueAt: string;
  nowMs: number;
}

// A decided request is Approved, Rejected, Cancelled or Return of Funds (AB#ST-029, criterion 3, BR-MPA-05).
// Decided requests are read-only: every request action is refused (requestActionAllowed).
const DECIDED_STATUSES = ['approved', 'rejected', 'cancelled', 'return of funds'];

export function isRequestDecided(f: RequestActionFacts): boolean {
  return f.decision.trim() !== '' || DECIDED_STATUSES.includes(f.status.trim().toLowerCase());
}

// Overdue (BR-MPA-03): the request is past its due time. Same rule as requestActions in PaymentRequestDetail.tsx.
export function isRequestOverdue(f: RequestActionFacts): boolean {
  const dueMs = Date.parse(f.dueAt);
  return !Number.isNaN(dueMs) && f.nowMs > dueMs;
}

// Needs Routing: the stored status of a request with no owners yet (not routed).
function isNeedsRouting(f: RequestActionFacts): boolean {
  return f.status.trim().toLowerCase() === 'needs routing';
}

// PERM-17 to PERM-19, criteria 1-3. Returns true only when the action is allowed for the request state:
// - Approve, Reject, Confirm Return of Funds: not overdue, not decided, reason and amount set.
// - Update Request, Update Routing: not overdue, not decided.
// - Cancel: not decided (also allowed when overdue).
// AB#PAM-14, G-PRD-34 (DEC, FR-MPA-05): a Needs Routing request (not overdue) allows only Update Routing, Update Request and
// Cancel; Approve and Reject are refused for a Return of Funds reason, so only Confirm Return of Funds is offered there.
// AB#PAM-14, G-PRD-35 (D-002): Cancel and Confirm Return of Funds are not limited to the owners; the group check is in the route.
export function requestActionAllowed(action: RequestActionName, f: RequestActionFacts): boolean {
  if (isRequestDecided(f)) return false;
  if (action === 'Cancel') return true;
  if (isRequestOverdue(f)) return false;
  if (isNeedsRouting(f)) return action === 'Update Request' || action === 'Update Routing';
  if (action === 'Update Request' || action === 'Update Routing') return true;
  if (f.requestReason.trim() === '' || f.requestedAmount.trim() === '') return false;
  if ((action === 'Approve' || action === 'Reject') && isReturnOfFundsRequestReason(f.requestReason)) return false;
  return true;
}

// Reads the state the request action rules need. Runs inside the caller's transaction.
export function readRequestActionFacts(db: DatabaseSync, requestId: number, decision: string, nowMs: number): RequestActionFacts {
  const row = db
    .prepare(
      `SELECT COALESCE(STATUS, '') AS status, COALESCE(REQUEST_REASON, '') AS requestReason,
              COALESCE(REQUESTED_AMOUNT, '') AS requestedAmount, COALESCE(DUE_AT, '') AS dueAt
       FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?`
    )
    .get(requestId) as unknown as { status: string; requestReason: string; requestedAmount: string; dueAt: string } | undefined;
  if (!row) throw new Error('Payment request not found.');
  return { ...row, decision, nowMs };
}

// AB#ST-016, criterion 1 (VAL-01, VAL-02, BR-MPA-22): Approve is refused unless the stored Request Reason and Requested
// Amount pass the shared Update Request validation (reason in the list, amount a number of 0 or more). Checked here, on
// the server, before any email is prepared and again inside the decision transaction, so a POST to the decision route
// cannot approve a request with an invalid value.
export function assertApproveValues(db: DatabaseSync, requestId: number): void {
  const row = db
    .prepare(
      "SELECT COALESCE(REQUEST_REASON, '') AS requestReason, COALESCE(REQUESTED_AMOUNT, '') AS requestedAmount FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?"
    )
    .get(requestId) as unknown as { requestReason: string; requestedAmount: string } | undefined;
  if (!row) throw new Error('Payment request not found.');
  const { errors } = validateUpdateRequestValues({
    requestReason: row.requestReason,
    otherDetail: '',
    requestedAmount: row.requestedAmount,
  });
  if (errors.requestReason !== undefined || errors.requestedAmount !== undefined) throw new Error('A value is required.');
}

// AB#ST-022, criterion 2 (AC4, BR-MPA-32): a SQLite lock conflict (busy or locked, including a failed read-to-write
// upgrade of a transaction). A parallel decision can cause it, so the caller re-reads the request state before it decides.
export function isSqliteLockConflict(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const e = err as { errcode?: unknown; message?: unknown };
  // SQLITE_BUSY (5) and SQLITE_LOCKED (6), also when given as extended result codes (low byte).
  if (typeof e.errcode === 'number' && [5, 6].includes(e.errcode & 0xff)) return true;
  return typeof e.message === 'string' && /database (table )?is locked|SQLITE_BUSY|SQLITE_LOCKED/i.test(e.message);
}

// AB#ST-022, criterion 2: true when the stored status of the request is a decided status. Used after a lock conflict.
// A read that hits a lock too is not treated as decided, so the original error is reported.
export function isRequestStatusDecidedOn(db: DatabaseSync, requestId: number): boolean {
  try {
    const row = db
      .prepare("SELECT COALESCE(STATUS, '') AS status FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?")
      .get(requestId) as unknown as { status: string } | undefined;
    return row !== undefined && isDecidedRequest({ status: row.status, decision: '' });
  } catch (err) {
    if (isSqliteLockConflict(err)) return false;
    throw err;
  }
}

// The signed-in user who decides. The caller takes it from the authenticated request, never from the request body.
export interface MpaDecisionActor {
  name: string;
  email: string;
}

// ST-017 AC1: the grant's PMS amounts at the moment of the decision. Empty when the grant holds no value.
export interface PmsGrantAmounts {
  authorized: string;
  charged: string;
  disbursed: string;
  expired: string;
}

export interface MpaDecisionOutcome {
  status: string;
  // AB#ST-030, criterion 2 (BR-MPA-29): the source stored with the decision ("In App" or "Email"). Stored only; the
  // screens do not display it.
  source: string;
  // To and CC addresses of the decision email; both empty for Cancel.
  recipients: string[];
  cc: string[];
}
