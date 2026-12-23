import { ModalFrame } from './ModalFrame';
// AB#ST-016, criteria 2-3 (FR-MPA-08, POP-01, BR-MPA-22): the Confirm Approval pop-up. Server-rendered: a dialog with a
// form posting back to the Approve path with step=confirm. Cancel returns to the request without a decision; Confirm
// records the approval.

// POP-01: the line that says the action cannot be undone once confirmed.
export const APPROVE_CANNOT_BE_UNDONE_TEXT = 'This action cannot be undone once it is confirmed.';

export interface ApproveConfirmDialogProps {
  requestRef: string;
  // The PMS requester address the decision email is sent to (N-04).
  requesterEmail: string;
  // AB#ST-016, criterion 3: the server-issued token the Confirm POST must carry.
  confirmToken?: string;
}

// AB#PAM-11, criterion 5: the optional Decision Note entered with Approve, Reject or Confirm Return of Funds. Posted as
// decisionNote; at most 255 characters (the server refuses a longer note).
export const DECISION_NOTE_MAX_LENGTH_UI = 255;

export function DecisionNoteField() {
  return (
    <p>
      <label htmlFor="decision-note">Decision Note</label>
      <br />
      <textarea id="decision-note" name="decisionNote" rows={3} cols={50} maxLength={DECISION_NOTE_MAX_LENGTH_UI} />
    </p>
  );
}

export function approveConfirmText(requesterEmail: string): string {
  return `Please confirm the approval for this payment request. PMS will be notified of the decision at email address ${requesterEmail}.`;
}

export function ApproveConfirmDialog({ requestRef, requesterEmail, confirmToken = '' }: ApproveConfirmDialogProps) {
  const base = `/payment-requests/${requestRef}`;
  return (
    <main>
      <ModalFrame titleId="ap-title" title="Confirm Approval" closeHref={base}>
        <p>{approveConfirmText(requesterEmail)}</p>
        <p>{APPROVE_CANNOT_BE_UNDONE_TEXT}</p>
        <form method="post" action={`${base}/approve`}>
          <input type="hidden" name="step" value="confirm" />
          <input type="hidden" name="confirmToken" value={confirmToken} />
          <DecisionNoteField />
          <footer className="modal-footer">
            <a href={base} role="button" autoFocus>
              Cancel
            </a>
            <button type="submit">Confirm</button>
          </footer>
        </form>
      </ModalFrame>
    </main>
  );
}
