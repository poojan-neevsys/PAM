// AB#ST-019, criteria 1-2 (FR-MPA-10, POP-03, VAL-05, BR-MPA-23): the Confirm Cancellation pop-up. Server-rendered. It shows
// the cancellation text and the Reason for Cancellation (8-255 characters, the VAL-04 message when it is not valid). Confirm
// posts the reason; Cancel returns to the request without a decision.

import { ModalFrame } from './ModalFrame';

export const CANCEL_CONFIRM_TEXT =
  'Payment requests should only be cancelled if the request was created erroneously. The payment request will be marked as "Cancelled" and no email correspondence will be sent out.';

export interface CancelDialogProps {
  requestRef: string;
  // The reason as typed (kept on a validation error); '' for a new form.
  reason: string;
  // The VAL-04 / VAL-05 message when the reason is not valid.
  error?: string;
}

export function CancelDialog({ requestRef, reason, error }: CancelDialogProps) {
  const base = `/payment-requests/${requestRef}`;
  return (
    <main>
      {/* AB#PAM-14, U-01 G-PRD-22 (AC11, AC12): the dialog uses the shared modal frame; Cancel is the secondary action at the left. */}
      <ModalFrame titleId="cn-title" title="Confirm Cancellation" closeHref={base}>
        <p>{CANCEL_CONFIRM_TEXT}</p>
        <form method="post" action={`${base}/cancel`}>
          <input type="hidden" name="step" value="confirm" />
          <p>
            <label htmlFor="cn-reason">Reason for Cancellation</label>
            <br />
            <textarea
              id="cn-reason"
              name="cancelReason"
              rows={4}
              cols={50}
              defaultValue={reason}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'cn-reason-error' : undefined}
              autoFocus
            />
            {error && (
              <span id="cn-reason-error" role="alert">
                {' '}
                {error}
              </span>
            )}
          </p>
          <footer className="modal-footer">
            <a href={base} role="button">
              Cancel
            </a>
            <button type="submit">Confirm</button>
          </footer>
        </form>
      </ModalFrame>
    </main>
  );
}
