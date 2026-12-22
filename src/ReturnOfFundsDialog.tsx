import { DecisionNoteField } from './ApproveDialog';
import { ModalFrame } from './ModalFrame';
import {
  RETURN_OF_FUNDS_ACTION_REQUIRED_TEXT,
  RETURN_OF_FUNDS_CONFIRM_TEXT,
  RETURN_OF_FUNDS_OPTIONS,
  RETURN_OF_FUNDS_REOPEN_OPTION,
  returnOfFundsConfirmText,
} from './paymentRequestAlerts';

// AB#ST-020 (FR-MPA-11, POP-04, POP-05, VAL-06, BR-MPA-22, BR-MPA-24 to BR-MPA-26): the Confirm Return of Funds pop-ups.
// Server-rendered: each view is a page with a dialog and a form posting back to the same path.
// - confirm: the Return of Funds pop-up with the required Response to Request (AC2, AC3). CONFIRM stays disabled until a
//   response is chosen (AB#PAM-14, U-18.2 G-PRD-30, AC2).
// - action-required: the notice shown when the reopen option is chosen (AC4); its OK returns to the confirm view.
// The Update Request form that comes first when the Request Reason or Requested Amount is empty is the shared
// UpdateRequestDialog (AB#PAM-14, U-18.2 G-PRD-31), rendered by the route.

export type ReturnOfFundsView = 'confirm' | 'action-required';

// AB#ST-020, criterion 4 (POP-05): choosing the reopen option opens the Action Required notice. The reopen radio
// carries the notice's URL; this script follows it when the option is chosen. Without script the POST of the
// confirm step still shows the notice (server.ts). The same script enables CONFIRM once any response is chosen
// (AB#PAM-14, U-18.2 G-PRD-30).
export const RETURN_OF_FUNDS_SCRIPT = `(function(){var rs=document.querySelectorAll('input[name=responseToRequest][data-reopen-url]'),c=document.getElementById('rof-confirm'),all=document.querySelectorAll('input[name=responseToRequest]');
Array.prototype.forEach.call(all,function(r){r.addEventListener('change',function(){if(c&&r.checked)c.disabled=false;});});
Array.prototype.forEach.call(rs,function(r){r.addEventListener('change',function(){if(r.checked)window.location.href=r.getAttribute('data-reopen-url');});});})();`;

export interface ReturnOfFundsDialogProps {
  requestRef: string;
  view: ReturnOfFundsView;
  // The PMS requester address the decision email is sent to (shown in the confirm view).
  requesterEmail?: string;
  // Field messages keyed by field name (responseToRequest).
  errors?: Record<string, string>;
  // The option preselected in the confirm view.
  selected?: string;
  // Server-issued acknowledgement of the Action Required notice (returnOfFundsAck.ts). The action-required view
  // carries it in its OK link; the confirm view carries it to the confirming submit.
  ackToken?: string;
}

export function ReturnOfFundsDialog({
  requestRef,
  view,
  requesterEmail = '',
  errors = {},
  selected = '',
  ackToken = '',
}: ReturnOfFundsDialogProps) {
  const base = `/payment-requests/${requestRef}`;
  const action = `${base}/confirm-return-of-funds`;

  if (view === 'confirm') {
    return (
      <main>
        {/* AB#PAM-14, U-18.2 G-PRD-28 (AC1): the Return of Funds dialog uses the shared modal frame. */}
        <ModalFrame titleId="rof-title" title="Return of Funds" closeHref={base}>
          {/* AB#PAM-14, U-18.2 G-PRD-28 (AC1): the two paragraphs of the Appian dialog. */}
          <p>{returnOfFundsConfirmText(requesterEmail)}</p>
          <p>{RETURN_OF_FUNDS_CONFIRM_TEXT}</p>
          <form method="post" action={action}>
            <input type="hidden" name="step" value="confirm" />
            {ackToken !== '' ? <input type="hidden" name="ack" value={ackToken} /> : null}
            <fieldset aria-describedby={errors.responseToRequest ? 'rof-response-error' : undefined}>
              <legend>Response to Request</legend>
              {RETURN_OF_FUNDS_OPTIONS.map((option, i) => (
                <p key={option}>
                  <input
                    type="radio"
                    id={`rof-response-${i}`}
                    name="responseToRequest"
                    value={option}
                    defaultChecked={option === selected}
                    autoFocus={i === 0}
                    data-reopen-url={option === RETURN_OF_FUNDS_REOPEN_OPTION ? `${action}?choice=reopen` : undefined}
                  />{' '}
                  <label htmlFor={`rof-response-${i}`}>{option}</label>
                </p>
              ))}
              {errors.responseToRequest && (
                <p id="rof-response-error" role="alert">
                  {errors.responseToRequest}
                </p>
              )}
            </fieldset>
            <DecisionNoteField />
            {/* AB#PAM-14, U-18.2 G-PRD-30 (AC2): CONFIRM is disabled until a response is chosen. */}
            <footer className="modal-footer">
              <a href={base} role="button">
                Cancel
              </a>
              <button type="submit" id="rof-confirm" disabled={selected === ''}>
                Confirm
              </button>
            </footer>
          </form>
        </ModalFrame>
      </main>
    );
  }

  return (
    <main>
      <ModalFrame titleId="rof-title" title="Action Required" closeHref={base}>
        <p>{RETURN_OF_FUNDS_ACTION_REQUIRED_TEXT}</p>
        <footer className="modal-footer">
          <a role="button" href={`${action}?choice=reopen&ack=${encodeURIComponent(ackToken)}`}>
            OK
          </a>
        </footer>
      </ModalFrame>
    </main>
  );
}
