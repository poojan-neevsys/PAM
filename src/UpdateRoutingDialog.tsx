import type { RoutingMatch, UpdateRoutingValues } from './mpaUpdateRouting';

// AB#ST-015 (FR-MPA-07, POP-06, POP-07, VAL-07 to VAL-10): the Update Routing Info pop-up and its Confirm step.
// Server-rendered: a form posting back to /payment-requests/<Request ID>/update-routing. The step is a submit button
// named "step": next (validate and show the confirmation), back, confirm, add-owner and remove:<row>.

export interface UpdateRoutingDialogProps {
  requestRef: string;
  // choose: the routing option, the values and the owners list. confirm: the matched details (match null = no match).
  view: 'choose' | 'confirm';
  values: UpdateRoutingValues;
  // Field messages keyed by field name (routingOption, documentNumber, subaccountNumber, payeeAccountNumber, owners).
  errors?: Record<string, string>;
  match?: RoutingMatch | null;
}

export function UpdateRoutingDialog({ requestRef, view, values, errors = {}, match = null }: UpdateRoutingDialogProps) {
  const base = `/payment-requests/${requestRef}`;
  const action = `${base}/update-routing`;
  if (view === 'confirm') {
    const recipients = [...new Set((match?.grants ?? []).map((g) => g.recipient).filter((r) => r !== ''))];
    return (
      <main>
        <section role="dialog" aria-modal="true" aria-labelledby="urt-title">
          <h1 id="urt-title">Confirm Updated Routing Info</h1>
          <form method="post" action={action}>
            <input type="hidden" name="routingOption" value={values.routingOption} />
            <input type="hidden" name="documentNumber" value={values.documentNumber} />
            <input type="hidden" name="subaccountNumber" value={values.subaccountNumber} />
            <input type="hidden" name="payeeAccountNumber" value={values.payeeAccountNumber} />
            {values.owners.map((o, i) => (
              <input key={i} type="hidden" name="owner" value={o} />
            ))}
            <dl>
              <dt>Document Number</dt>
              <dd>{match?.documentNumber ?? ''}</dd>
              <dt>FAIN(s)</dt>
              <dd>{(match?.grants ?? []).map((g) => g.fain).join(', ')}</dd>
              <dt>Recipient</dt>
              <dd>{recipients.join(', ')}</dd>
            </dl>
            <table aria-label="PMS status per grant">
              <thead>
                <tr>
                  <th scope="col">FAIN</th>
                  <th scope="col">Recipient</th>
                  <th scope="col">PMS Status</th>
                </tr>
              </thead>
              <tbody>
                {(match?.grants ?? []).map((g) => (
                  <tr key={g.fain}>
                    <td>{g.fain}</td>
                    <td>{g.recipient}</td>
                    <td>{g.pmsStatus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              <button type="submit" name="step" value="back">
                Back
              </button>{' '}
              {/* AB#ST-015, criterion 5: Confirm is disabled when nothing matches. */}
              <button type="submit" name="step" value="confirm" disabled={match === null}>
                Confirm
              </button>
            </p>
          </form>
        </section>
      </main>
    );
  }
  const routingError = errors.routingOption;
  return (
    <main>
      <section role="dialog" aria-modal="true" aria-labelledby="urt-title">
        <h1 id="urt-title">Update Routing Info</h1>
        <p>{UPDATE_ROUTING_INTRO}</p>
        <form method="post" action={action} noValidate>
          {/* Pressing Enter in a text field submits Next, not the first Remove button. */}
          <button type="submit" name="step" value="next" className="visually-hidden" tabIndex={-1}>
            Next
          </button>
          <fieldset>
            <legend>Routing option</legend>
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
          <p>
            <label htmlFor="urt-documentNumber">Document Number</label>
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
          <p>
            <label htmlFor="urt-subaccountNumber">Subaccount Number</label>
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
            <label htmlFor="urt-payeeAccountNumber">Payee Account Number</label>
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
                <button type="submit" name="step" value={`remove:${i}`}>
                  Remove<span className="visually-hidden"> owner email {i + 1}</span>
                </button>
              </p>
            ))}
            <p>
              <button type="submit" name="step" value="add-owner">
                Add Owner
              </button>
            </p>
          </fieldset>
          <p>
            {/* AB#ST-015, POP-06: Cancel returns to the request without saving. */}
            <a href={base} role="button">
              Cancel
            </a>{' '}
            <button type="submit" name="step" value="next">
              Next
            </button>
          </p>
        </form>
      </section>
    </main>
  );
}

// POP-06 intro text, shown as written in the story.
export const UPDATE_ROUTING_INTRO =
  'Routing based on the Document Number -or- Sub Account + Payee Account Numbers. If a match is found, the request will be routed to the assigned GMS, GMO, and corresponding Payment Request Inbox email addresses associated to the Grant Program.';
