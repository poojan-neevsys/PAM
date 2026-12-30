import type { RoutingMatch, UpdateRoutingValues } from './mpaUpdateRouting';
import { ModalFrame } from './ModalFrame';
import { EMPTY_VALUE } from './emptyValue';

// AB#ST-015 (FR-MPA-07, POP-06, POP-07, VAL-07 to VAL-10): the Update Routing pop-up and its Confirm Update Routing step.
// Server-rendered, in the shared modal frame: a form posting back to /payment-requests/<Request ID>/update-routing. The step
// is a submit button named "step": next (validate and show the confirmation), back, confirm, add-owner and remove:<row>.

export interface UpdateRoutingDialogProps {
  requestRef: string;
  // choose: the routing option, the values and the owners list. confirm: the matched details (match null = no match).
  view: 'choose' | 'confirm';
  values: UpdateRoutingValues;
  // Field messages keyed by field name (routingOption, documentNumber, subaccountNumber, payeeAccountNumber, owners).
  errors?: Record<string, string>;
  match?: RoutingMatch | null;
}

// AB#PAM-14, G-PRD-25 (AC3): only the field(s) of the chosen routing option are shown. The script follows the radio
// choice; the server renders the same state for the chosen option. A hidden group is also disabled, so its boxes are not sent.
export const UPDATE_ROUTING_SCRIPT = `(function(){var rs=document.querySelectorAll('input[name=routingOption]');
function sync(){var v='';Array.prototype.forEach.call(rs,function(r){if(r.checked)v=r.value;});
document.querySelectorAll('[data-routing-option]').forEach(function(el){el.hidden=el.disabled=el.getAttribute('data-routing-option')!==v;});}
Array.prototype.forEach.call(rs,function(r){r.addEventListener('change',sync);});sync();})();`;

const FIELD_GROUP_STYLE = { border: 0, margin: 0, padding: 0, minWidth: 0 } as const;

// AB#PAM-14, G-PRD-26 (AC4): the text of the Confirm Update Routing pop-up, as written in the story.
export const UPDATE_ROUTING_CONFIRM_TEXT =
  'Based on your provided Document Number, the Payment Request will be routed to the following grant and recipient:';

export function UpdateRoutingDialog({ requestRef, view, values, errors = {}, match = null }: UpdateRoutingDialogProps) {
  const base = `/payment-requests/${requestRef}`;
  const action = `${base}/update-routing`;
  if (view === 'confirm') {
    const grants = match?.grants ?? [];
    // AB#ST-015, criterion 1-2: the owners shown are the owners that Confirm saves (the owner lookup, not typed values).
    const owners = match?.owners ?? [];
    const recipients = [...new Set(grants.map((g) => g.recipient).filter((r) => r !== ''))];
    const cell: React.CSSProperties = { minWidth: 0 };
    return (
      <main>
        {/* AB#PAM-14, G-PRD-23 and G-PRD-26 (AC4-AC6): the title, the text, the document box and the Linked Information card. */}
        <ModalFrame titleId="urt-title" title="Confirm Update Routing" closeHref={base}>
          <p>{UPDATE_ROUTING_CONFIRM_TEXT}</p>
          <form method="post" action={action}>
            <input type="hidden" name="routingOption" value={values.routingOption} />
            <input type="hidden" name="documentNumber" value={values.documentNumber} />
            <input type="hidden" name="subaccountNumber" value={values.subaccountNumber} />
            <input type="hidden" name="payeeAccountNumber" value={values.payeeAccountNumber} />
            {values.owners.map((o, i) => (
              <input key={i} type="hidden" name="owner" value={o} />
            ))}
            {/* AB#PAM-14, G-PRD-26 (AC5): the provided Document Number, centred. */}
            <div style={{ textAlign: 'center', border: '1px solid var(--border, #d6d6d6)', padding: '12px', margin: '12px 0' }}>
              <p>Your Provided Document Number</p>
              <p>
                <strong>{match?.documentNumber ?? ''}</strong>
              </p>
            </div>
            {/* AB#PAM-14, G-PRD-26 (AC6): Linked Information in three columns. */}
            <section aria-labelledby="urt-linked-title" style={{ border: '1px solid var(--border, #d6d6d6)', padding: '12px' }}>
              <h2 id="urt-linked-title" style={{ fontSize: '1rem' }}>
                Linked Information
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '16px' }}>
                <div style={cell}>
                  <p>
                    <strong>Grant Number</strong>
                  </p>
                  {grants.map((g) => (
                    <p key={g.fain}>{g.fain}</p>
                  ))}
                  <p>
                    <strong>Budget Period</strong>
                  </p>
                  {grants.map((g) => (
                    <p key={g.fain}>{g.budgetPeriod !== '' ? g.budgetPeriod : EMPTY_VALUE}</p>
                  ))}
                </div>
                <div style={cell}>
                  <p>
                    <strong>PMS Status</strong>
                  </p>
                  {grants.map((g) => (
                    <p key={g.fain}>{g.pmsStatus}</p>
                  ))}
                  <p>
                    <strong>Recipient</strong>
                  </p>
                  {recipients.map((r) => (
                    <p key={r}>{r}</p>
                  ))}
                </div>
                <div style={cell}>
                  <p>
                    <strong>Owner(s)</strong>
                  </p>
                  {/* AB#ST-015, criterion 3: with no owner found, Owner(s) shows a dash. */}
                  {owners.length === 0 ? <p>{EMPTY_VALUE}</p> : owners.map((o, i) => <p key={i}>{o}</p>)}
                </div>
              </div>
            </section>
            <footer className="modal-footer">
              {/* AB#ST-015, criterion 5: Confirm is disabled when nothing matches. */}
              <button type="submit" name="step" value="back" className="btn-outline">
                Back
              </button>
              <button type="submit" name="step" value="confirm" disabled={match === null}>
                Confirm
              </button>
            </footer>
          </form>
        </ModalFrame>
      </main>
    );
  }
  const routingError = errors.routingOption;
  const showDocumentNumber = values.routingOption === 'documentNumber';
  const showAccountNumbers = values.routingOption === 'subaccount';
  return (
    <main>
      {/* AB#PAM-14, G-PRD-23 (AC1): the shared modal titled "Update Routing". */}
      <ModalFrame titleId="urt-title" title="Update Routing" closeHref={base}>
        <p>{UPDATE_ROUTING_INTRO}</p>
        <form method="post" action={action} noValidate>
          {/* Pressing Enter in a text field submits Next, not the first Remove button. */}
          <button type="submit" name="step" value="next" className="visually-hidden" tabIndex={-1}>
            Next
          </button>
          <fieldset>
            {/* AB#PAM-14, G-PRD-24 (AC2): bold label with the required asterisk. */}
            <legend>
              <strong>Select Routing Option *</strong>
            </legend>
            {routingError && (
              <p role="alert" id="urt-routingOption-error">
                {routingError}
              </p>
            )}
            <p>
              <input
                type="radio"
                id="urt-opt-documentNumber"
                name="routingOption"
                value="documentNumber"
                defaultChecked={values.routingOption === 'documentNumber'}
                autoFocus={routingError !== undefined}
                aria-invalid={routingError ? true : undefined}
              />{' '}
              <label htmlFor="urt-opt-documentNumber">Document Number</label>
            </p>
            <p>
              <input
                type="radio"
                id="urt-opt-subaccount"
                name="routingOption"
                value="subaccount"
                defaultChecked={values.routingOption === 'subaccount'}
              />{' '}
              <label htmlFor="urt-opt-subaccount">Sub Account and Payee Account Numbers</label>
            </p>
          </fieldset>
          {/* AB#PAM-14, G-PRD-25 (AC3): the field of the Document Number option. */}
          <fieldset data-routing-option="documentNumber" hidden={!showDocumentNumber} style={FIELD_GROUP_STYLE}>
          <p>
            <label htmlFor="urt-documentNumber">Document Number *</label>
            <br />
            <input
              id="urt-documentNumber"
              name="documentNumber"
              type="text"
              defaultValue={values.documentNumber}
              aria-invalid={errors.documentNumber ? true : undefined}
              aria-describedby={errors.documentNumber ? 'urt-documentNumber-error' : undefined}
              autoFocus={errors.documentNumber !== undefined}
            />
            {errors.documentNumber && (
              <span id="urt-documentNumber-error" role="alert">
                {' '}
                {errors.documentNumber}
              </span>
            )}
          </p>
          </fieldset>
          {/* AB#PAM-14, G-PRD-25 (AC3): the two account fields of the Sub Account and Payee Account Numbers option. */}
          <fieldset data-routing-option="subaccount" hidden={!showAccountNumbers} style={FIELD_GROUP_STYLE}>
          <p>
            <label htmlFor="urt-subaccountNumber">Subaccount Number *</label>
            <br />
            <input
              id="urt-subaccountNumber"
              name="subaccountNumber"
              type="text"
              defaultValue={values.subaccountNumber}
              aria-invalid={errors.subaccountNumber ? true : undefined}
              aria-describedby={errors.subaccountNumber ? 'urt-subaccountNumber-error' : undefined}
              autoFocus={errors.subaccountNumber !== undefined}
            />
            {errors.subaccountNumber && (
              <span id="urt-subaccountNumber-error" role="alert">
                {' '}
                {errors.subaccountNumber}
              </span>
            )}
          </p>
          <p>
            <label htmlFor="urt-payeeAccountNumber">Payee Account Number *</label>
            <br />
            <input
              id="urt-payeeAccountNumber"
              name="payeeAccountNumber"
              type="text"
              defaultValue={values.payeeAccountNumber}
              aria-invalid={errors.payeeAccountNumber ? true : undefined}
              aria-describedby={errors.payeeAccountNumber ? 'urt-payeeAccountNumber-error' : undefined}
              autoFocus={errors.payeeAccountNumber !== undefined}
            />
            {errors.payeeAccountNumber && (
              <span id="urt-payeeAccountNumber-error" role="alert">
                {' '}
                {errors.payeeAccountNumber}
              </span>
            )}
          </p>
          </fieldset>
          {/* AB#ST-015, criterion 4 (VAL-10): the owner error is tied to the Owners fieldset and to each owner input. */}
          <fieldset aria-describedby={errors.owners ? 'urt-owners-error' : undefined}>
            <legend>Owners</legend>
            {errors.owners && (
              <p role="alert" id="urt-owners-error">
                {errors.owners}
              </p>
            )}
            {values.owners.map((email, i) => (
              <p key={i}>
                <label htmlFor={`urt-owner-${i}`}>Owner Email {i + 1}</label>
                <br />
                <input
                  id={`urt-owner-${i}`}
                  name="owner"
                  type="text"
                  defaultValue={email}
                  aria-invalid={errors.owners ? true : undefined}
                  aria-describedby={errors.owners ? 'urt-owners-error' : undefined}
                />{' '}
                <button type="submit" name="step" value={`remove:${i}`} className="btn-outline" style={{ alignSelf: 'flex-start' }}>
                  Remove<span className="visually-hidden"> owner email {i + 1}</span>
                </button>
              </p>
            ))}
            <p>
              <button type="submit" name="step" value="add-owner" className="btn-outline" style={{ alignSelf: 'flex-start' }}>
                Add Owner
              </button>
            </p>
          </fieldset>
          <footer className="modal-footer">
            {/* AB#PAM-14, POP-06: Cancel returns to the request without saving. */}
            <a href={base} role="button">
              Cancel
            </a>
            <button type="submit" name="step" value="next">
              Next
            </button>
          </footer>
        </form>
      </ModalFrame>
    </main>
  );
}

// AB#PAM-14, G-PRD-27 (AC7): the notice the Confirm Update Routing redirect carries to the Payment Request Detail page.
export const ROUTING_UPDATED_NOTICE = 'routing-updated';

// AB#PAM-14, G-PRD-27 (AC7): the "Action completed" message shown after a routing update (role status, read by screen readers).
export function ActionCompletedToast() {
  return (
    <div role="status" data-toast="action-completed" style={{ position: 'fixed', top: '16px', right: '16px', zIndex: 1000, background: '#ECF3EC', borderLeft: '4px solid #005C0F', padding: '12px 16px', color: 'var(--text)' }}>
      Action completed
    </div>
  );
}

// AB#PAM-15 R-25, criteria 1-2: the change was saved but the notification email failed. The redirect back to the request
// page carries this notice, and the page shows that the change is saved and the email was not sent.
export const EMAIL_NOT_SENT_NOTICE = 'email-not-sent';

export function EmailNotSentNotice() {
  return (
    <div role="status" data-toast="email-not-sent" style={{ position: 'fixed', top: '16px', right: '16px', zIndex: 1000, background: '#FFF4E5', borderLeft: '4px solid #8A4B00', padding: '12px 16px', color: 'var(--text)' }}>
      Saved. The notification email could not be sent.
    </div>
  );
}

// POP-06 intro text, shown as written in the story.
export const UPDATE_ROUTING_INTRO =
  'Routing based on the Document Number -or- Sub Account + Payee Account Numbers. If a match is found, the request will be routed to the assigned GMS, GMO, and corresponding Payment Request Inbox email addresses associated to the Grant Program.';
