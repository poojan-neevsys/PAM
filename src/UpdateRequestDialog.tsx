import { ModalFrame } from './ModalFrame';
import {
  OTHER_DETAIL_MAX_LENGTH,
  OTHER_REQUEST_REASON,
  REQUEST_REASONS,
} from './paymentRequestAlerts';
import type { UpdateRequestValues } from './paymentRequestAlerts';

// AB#ST-014 (FR-MPA-06, POP-08, BR-MPA-30, VAL-01 to VAL-03): the Update Request pop-up. Server-rendered: a dialog with a
// form posting back to /payment-requests/<Request ID>/update-request. Cancel returns to the request; Save submits.

export interface UpdateRequestDialogProps {
  requestRef: string;
  values: UpdateRequestValues;
  // Field messages keyed by field name (requestReason, otherDetail, requestedAmount).
  errors?: Record<string, string>;
  // AB#ST-016 (Approve): the same form posted to the Approve path as its first step, labelled Next. Defaults: the
  // Update Request path, no step field, labelled Save.
  action?: string;
  step?: string;
  submitLabel?: string;
}

// AB#ST-014, criterion 2: the Other Reason field is shown only when the reason is Other. The script switches it on
// change; the server also renders it when the stored or submitted reason is Other.
export const UPDATE_REQUEST_SCRIPT = `(function(){var s=document.getElementById('ur-requestReason'),o=document.getElementById('ur-otherDetail-wrap');if(!s||!o)return;s.addEventListener('change',function(){o.hidden=s.value!=='${OTHER_REQUEST_REASON}';});})();`;

const FIELD_ORDER = ['requestReason', 'otherDetail', 'requestedAmount'] as const;

export function UpdateRequestDialog({ requestRef, values, errors = {}, action: actionPath, step, submitLabel = 'Save' }: UpdateRequestDialogProps) {
  const base = `/payment-requests/${requestRef}`;
  const action = actionPath ?? `${base}/update-request`;
  // Focus moves to the first field with an error; otherwise to the reason dropdown.
  const focusField = FIELD_ORDER.find((k) => errors[k]) ?? 'requestReason';
  const otherShown = values.requestReason === OTHER_REQUEST_REASON;
  return (
    <main>
      <ModalFrame titleId="ur-title" title="Update Request" closeHref={base}>
        <form method="post" action={action}>
          {step !== undefined && <input type="hidden" name="step" value={step} />}
          <p>
            <label htmlFor="ur-requestReason">Request Reason</label>
            <br />
            <select
              id="ur-requestReason"
              name="requestReason"
              defaultValue={values.requestReason}
              aria-invalid={errors.requestReason ? true : undefined}
              aria-describedby={errors.requestReason ? 'ur-requestReason-error' : undefined}
              autoFocus={focusField === 'requestReason'}
            >
              {/* AB#PAM-14, U-18.2 G-PRD-33 (08V §3): the dropdown placeholder is "--- Select ---". */}
              <option value="">--- Select ---</option>
              {REQUEST_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            {errors.requestReason && (
              <span id="ur-requestReason-error" role="alert">
                {' '}
                {errors.requestReason}
              </span>
            )}
          </p>
          <p id="ur-otherDetail-wrap" hidden={!otherShown}>
            <label htmlFor="ur-otherDetail">Other Reason</label>
            <br />
            <input
              id="ur-otherDetail"
              name="otherDetail"
              type="text"
              maxLength={OTHER_DETAIL_MAX_LENGTH}
              defaultValue={values.otherDetail}
              aria-invalid={errors.otherDetail ? true : undefined}
              aria-describedby={errors.otherDetail ? 'ur-otherDetail-error' : undefined}
              autoFocus={focusField === 'otherDetail'}
            />
            {errors.otherDetail && (
              <span id="ur-otherDetail-error" role="alert">
                {' '}
                {errors.otherDetail}
              </span>
            )}
          </p>
          <p>
            <label htmlFor="ur-requestedAmount">Requested Amount</label>
            <br />
            <input
              id="ur-requestedAmount"
              name="requestedAmount"
              type="text"
              inputMode="decimal"
              defaultValue={values.requestedAmount}
              aria-invalid={errors.requestedAmount ? true : undefined}
              aria-describedby={errors.requestedAmount ? 'ur-requestedAmount-error' : undefined}
              autoFocus={focusField === 'requestedAmount'}
            />
            {errors.requestedAmount && (
              <span id="ur-requestedAmount-error" role="alert">
                {' '}
                {errors.requestedAmount}
              </span>
            )}
          </p>
          <footer className="modal-footer">
            {/* AB#ST-014, criterion 1: Cancel is presented as a button; it still returns to the request without saving. */}
            <a href={base} role="button">
              Cancel
            </a>
            <button type="submit">{submitLabel}</button>
          </footer>
        </form>
      </ModalFrame>
    </main>
  );
}
