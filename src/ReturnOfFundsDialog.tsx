import {
  RETURN_OF_FUNDS_ACTION_REQUIRED_TEXT,
  RETURN_OF_FUNDS_OPTIONS,
  RETURN_OF_FUNDS_REOPEN_OPTION,
  RETURN_OF_FUNDS_TEXT,
} from './paymentRequestAlerts';

// AB#ST-020 (FR-MPA-11, POP-04, POP-05, VAL-06, BR-MPA-22, BR-MPA-24 to BR-MPA-26): the Confirm Return of Funds pop-ups.
// Server-rendered: each view is a page with a dialog and a form posting back to the same path.
// - update: the Update Request form, shown first when the Request Reason or Requested Amount is empty (AC1).
// - confirm: the Return of Funds pop-up with the required Response to Request (AC2, AC3).
// - action-required: the notice shown when the reopen option is chosen (AC4); its OK returns to the confirm view.

export interface ReturnOfFundsValues {
  requestedAmount: string;
  requestReason: string;
  otherDetail: string;
  subaccountNumber: string;
  payeeAccountNumber: string;
}

export type ReturnOfFundsView = 'update' | 'confirm' | 'action-required';

// AB#ST-020, criterion 4 (POP-05): choosing the reopen option opens the Action Required notice. The reopen radio
// carries the notice's URL; this script follows it when the option is chosen. Without script the POST of the
// confirm step still shows the notice (server.ts).
export const RETURN_OF_FUNDS_SCRIPT = `(function(){var rs=document.querySelectorAll('input[name=responseToRequest][data-reopen-url]');
Array.prototype.forEach.call(rs,function(r){r.addEventListener('change',function(){if(r.checked)window.location.href=r.getAttribute('data-reopen-url');});});})();`;

export interface ReturnOfFundsDialogProps {
  requestRef: string;
  view: ReturnOfFundsView;
  values?: ReturnOfFundsValues;
  // Field messages keyed by field name (requestedAmount, requestReason, responseToRequest).
  errors?: Record<string, string>;
  // The option preselected in the confirm view.
  selected?: string;
  // Server-issued acknowledgement of the Action Required notice (returnOfFundsAck.ts). The action-required view
  // carries it in its OK link; the confirm view carries it to the confirming submit.
  ackToken?: string;
}

function TextField({
  id,
  label,
  name,
  value,
  error,
}: {
  id: string;
  label: string;
  name: string;
  value: string;
  error?: string;
}) {
  return (
    <p>
      <label htmlFor={id}>{label}</label>
      <br />
      <input
        id={id}
        name={name}
        type="text"
        defaultValue={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && (
        <span id={`${id}-error`} role="alert">
          {' '}
          {error}
        </span>
      )}
    </p>
  );
}

export function ReturnOfFundsDialog({
  requestRef,
  view,
  values,
  errors = {},
  selected = '',
  ackToken = '',
}: ReturnOfFundsDialogProps) {
  const base = `/payment-requests/${requestRef}`;
  const action = `${base}/confirm-return-of-funds`;

  if (view === 'update') {
    const v: ReturnOfFundsValues = values ?? {
      requestedAmount: '',
      requestReason: '',
      otherDetail: '',
      subaccountNumber: '',
      payeeAccountNumber: '',
    };
    return (
      <main>
        <section role="dialog" aria-modal="true" aria-labelledby="rof-title">
          <h1 id="rof-title">Update Request</h1>
          <form method="post" action={action}>
            <input type="hidden" name="step" value="update" />
            <TextField id="rof-requestReason" label="Request Reason" name="requestReason" value={v.requestReason} error={errors.requestReason} />
            <TextField id="rof-requestedAmount" label="Requested Amount" name="requestedAmount" value={v.requestedAmount} error={errors.requestedAmount} />
            <TextField id="rof-otherDetail" label="Other Detail" name="otherDetail" value={v.otherDetail} />
            <TextField id="rof-subaccountNumber" label="Subaccount Number" name="subaccountNumber" value={v.subaccountNumber} />
            <TextField id="rof-payeeAccountNumber" label="Payee Account Number" name="payeeAccountNumber" value={v.payeeAccountNumber} />
            <p>
              <a href={base}>Cancel</a> <button type="submit">Next</button>
            </p>
          </form>
        </section>
      </main>
    );
  }

  if (view === 'confirm') {
    return (
      <main>
        <section role="dialog" aria-modal="true" aria-labelledby="rof-title">
          <h1 id="rof-title">Return of Funds</h1>
          <p>{RETURN_OF_FUNDS_TEXT}</p>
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
            {/* AB#PAM-11, criterion 5: the optional decision note, saved with the decision and shown in the request History tab. */}
            <p>
              <label htmlFor="rof-decisionNote">Decision Note</label>
              <br />
              <textarea id="rof-decisionNote" name="decisionNote" maxLength={255} rows={3} />
            </p>
            <p>
              <a href={base}>Cancel</a> <button type="submit">Confirm</button>
            </p>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main>
      <section role="dialog" aria-modal="true" aria-labelledby="rof-title">
        <h1 id="rof-title">Action Required</h1>
        <p>{RETURN_OF_FUNDS_ACTION_REQUIRED_TEXT}</p>
        <p>
          <a role="button" href={`${action}?choice=reopen&ack=${encodeURIComponent(ackToken)}`}>
            OK
          </a>
        </p>
      </section>
    </main>
  );
}
