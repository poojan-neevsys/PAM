import { ModalFrame } from './ModalFrame';
// AB#ST-018, criteria 2-3 (FR-MPA-09, VAL-04, POP-02, BR-MPA-23): the Reject pop-ups. Server-rendered. The reason pop-up
// asks for the Reason for Rejection (VAL-04) and posts it with Next. The Confirm Rejection pop-up carries the checked
// reason and a server-issued token; Cancel returns to the request without a decision, Confirm records the rejection.
import { APPROVE_CANNOT_BE_UNDONE_TEXT, DecisionNoteField } from './ApproveDialog';

export function rejectConfirmText(requesterEmail: string): string {
  return `Please confirm the rejection for this payment request. PMS will be notified of the decision at email address ${requesterEmail}.`;
}

export interface RejectReasonDialogProps {
  requestRef: string;
  // The reason as typed (kept on a validation error); '' for a new form.
  reason: string;
  // The VAL-04 message when the reason is not valid.
  error?: string;
}

export function RejectReasonDialog({ requestRef, reason, error }: RejectReasonDialogProps) {
  const base = `/payment-requests/${requestRef}`;
  return (
    <main>
      <ModalFrame titleId="rj-title" title="Reject Payment Request" closeHref={base}>
        <form method="post" action={`${base}/reject`}>
          <input type="hidden" name="step" value="reason" />
          <p>
            <label htmlFor="rj-reason">Reason for Rejection</label>
            <br />
            <textarea
              id="rj-reason"
              name="rejectionReason"
              rows={4}
              cols={50}
              defaultValue={reason}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'rj-reason-error' : undefined}
              autoFocus
            />
            {error && (
              <span id="rj-reason-error" role="alert">
                {' '}
                {error}
              </span>
            )}
          </p>
          <footer className="modal-footer">
            <a href={base} role="button">
              Cancel
            </a>
            <button type="submit">Next</button>
          </footer>
        </form>
      </ModalFrame>
    </main>
  );
}

export interface RejectConfirmDialogProps {
  requestRef: string;
  // The PMS requester address the decision email is sent to (N-04).
  requesterEmail: string;
  // The Reason for Rejection checked on the reason pop-up; posted back with the confirmation.
  reason: string;
  // The server-issued token the Confirm POST must carry.
  confirmToken: string;
}

export function RejectConfirmDialog({ requestRef, requesterEmail, reason, confirmToken }: RejectConfirmDialogProps) {
  const base = `/payment-requests/${requestRef}`;
  return (
    <main>
      <ModalFrame titleId="rc-title" title="Confirm Rejection" closeHref={base}>
        <p>{rejectConfirmText(requesterEmail)}</p>
        <p>{APPROVE_CANNOT_BE_UNDONE_TEXT}</p>
        <form method="post" action={`${base}/reject`}>
          <input type="hidden" name="step" value="confirm" />
          <input type="hidden" name="rejectionReason" value={reason} />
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
