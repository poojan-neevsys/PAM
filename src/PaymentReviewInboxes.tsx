import { MAX_INBOX_EMAIL_ROWS } from './paymentReviewInbox';
import type { PaymentReviewInboxGroup } from './paymentReviewInbox';

// AB#ST-008 (FR-MGT-08, PF-07) / AB#ST-031 (BR-MPA-80): the All Payment Review Inboxes grid and the Grant Program Routing
// form. Server-rendered: every value is rendered by React (escaped); no raw HTML is used.

export interface PaymentReviewInboxesProps {
  // AB#ST-008, criterion 1: one group per grant program, with its active email addresses.
  groups: PaymentReviewInboxGroup[];
  // Status message after a change ("" when none).
  notice: string;
  // AB#ST-024, criterion 1 (PERM-09): false for a viewer who is not FEATURE_MPA_ROUTING; the Add and Update controls are not
  // shown. The server refuses the change pages and the save action for them anyway.
  canChange?: boolean;
}

// AB#ST-008, criterion 1: the grid grouped by grant program.
export function PaymentReviewInboxes({ groups, notice, canChange = true }: PaymentReviewInboxesProps) {
  return (
    <main>
      <h1>Payment Review Inboxes</h1>
      {notice !== '' && <p role="status">{notice}</p>}
      {canChange && (
        <p>
          <a href="/payment-review-inboxes?add=1" role="button">
            Add Inbox
          </a>
        </p>
      )}
      {groups.length === 0 ? (
        <p>No Payment Review Inboxes are active.</p>
      ) : (
        <table>
          <caption>All Payment Review Inboxes</caption>
          <thead>
            <tr>
              <th scope="col">Grant Program</th>
              <th scope="col">Email</th>
              <th scope="col">Last Updated By</th>
              <th scope="col">Last Updated On</th>
              {canChange && (
                <th scope="col">
                  <span className="visually-hidden">Action</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.grantProgram}>
                <th scope="row">{g.grantProgram}</th>
                <td>
                  <ul>
                    {g.emails.map((e) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                </td>
                <td>{g.lastUpdatedBy}</td>
                <td>{g.lastUpdatedAt}</td>
                {canChange && (
                  <td>
                    {/* AB#ST-008, criterion 6: the pencil opens the Update form for this program (tooltip = title). */}
                    <a
                      href={`/payment-review-inboxes?edit=${encodeURIComponent(g.grantProgram)}`}
                      title="Update this Grant Program Routing"
                      aria-label={`Update this Grant Program Routing for ${g.grantProgram}`}
                    >
                      <span aria-hidden="true">{'✎'}</span>
                    </a>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}

export interface GrantProgramRoutingFormProps {
  mode: 'add' | 'edit';
  // add: the grant programs with no active inbox (the only programs listed). edit: not used.
  programs: string[];
  // edit: the grant program being updated (shown, not changed). add: the program chosen ("" when none).
  program: string;
  // One entry per Email row.
  emails: string[];
  // Field errors keyed by grantProgram, form, or email-<row index>.
  errors: Record<string, string>;
  // The ACF agency domain the emails must be in.
  domain: string;
}

// AB#ST-008, criteria 2-5 (FR-MGT-08, VAL-11): the Add Grant Program Routing / Update Grant Program Routing form.
// Each Save, Add New Email and Delete posts to /payment-review-inboxes/save with a named step; the server re-renders the form.
export function GrantProgramRoutingForm({ mode, programs, program, emails, errors, domain }: GrantProgramRoutingFormProps) {
  const title = mode === 'add' ? 'Add Grant Program Routing' : 'Update Grant Program Routing';
  const programError = errors.grantProgram;
  const formError = errors.form;
  const firstEmailError = emails.findIndex((_, i) => errors[`email-${i}`] !== undefined);
  const hint = domain !== '' ? `Use an address in the ${domain} domain.` : '';
  return (
    <main>
      <h1>{title}</h1>
      {formError !== undefined && <p role="alert">{formError}</p>}
      {mode === 'add' && programs.length === 0 ? (
        <p>Every grant program already has an active Payment Review Inbox.</p>
      ) : (
        <form method="post" action="/payment-review-inboxes/save" noValidate>
          <input type="hidden" name="mode" value={mode} />
          {/* Pressing Enter in a field submits Save, not Add New Email or a Delete button. */}
          <button type="submit" name="step" value="save" className="visually-hidden" tabIndex={-1}>
            Save
          </button>
          {mode === 'add' ? (
            <p>
              <label htmlFor="pri-program">Grant Program</label>
              <br />
              <select
                id="pri-program"
                name="grantProgram"
                required
                defaultValue={program}
                aria-invalid={programError !== undefined ? true : undefined}
                aria-describedby={programError !== undefined ? 'pri-program-error' : undefined}
                autoFocus={programError !== undefined}
              >
                <option value="">Choose a grant program</option>
                {programs.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              {programError !== undefined && (
                <span id="pri-program-error" role="alert">
                  {' '}
                  {programError}
                </span>
              )}
            </p>
          ) : (
            <p>
              <span>Grant Program: </span>
              <strong>{program}</strong>
              <input type="hidden" name="grantProgram" value={program} />
            </p>
          )}
          <fieldset>
            <legend>Email</legend>
            {hint !== '' && <p id="pri-email-hint">{hint}</p>}
            {emails.map((email, i) => {
              const rowError = errors[`email-${i}`];
              return (
                <p key={i}>
                  <label htmlFor={`pri-email-${i}`}>Email {i + 1}</label>
                  <br />
                  <input
                    id={`pri-email-${i}`}
                    name="email"
                    type="email"
                    defaultValue={email}
                    aria-invalid={rowError !== undefined ? true : undefined}
                    aria-describedby={rowError !== undefined ? `pri-email-${i}-error` : undefined}
                    autoFocus={i === firstEmailError && programError === undefined}
                  />{' '}
                  {/* AB#ST-008, criterion 4: the delete icon is shown when more than one row exists. */}
                  {emails.length > 1 && (
                    <button type="submit" name="step" value={`remove:${i}`}>
                      <span aria-hidden="true">{'\u{1F5D1}'}</span>
                      <span className="visually-hidden"> Delete email {i + 1}</span>
                    </button>
                  )}
                  {rowError !== undefined && (
                    <span id={`pri-email-${i}-error`} role="alert">
                      {' '}
                      {rowError}
                    </span>
                  )}
                </p>
              );
            })}
            {/* AB#ST-008, criterion 4: the row limit is stated, and Add New Email is disabled when it is reached. */}
            <p>
              <button type="submit" name="step" value="add-email" disabled={emails.length >= MAX_INBOX_EMAIL_ROWS}>
                Add New Email
              </button>{' '}
              <span>Up to {MAX_INBOX_EMAIL_ROWS} email addresses.</span>
            </p>
          </fieldset>
          <p>
            <button type="submit" name="step" value="save">
              Save
            </button>{' '}
            {/* AB#ST-008, criterion 5: Cancel closes the form without saving. */}
            <a href="/payment-review-inboxes" role="button">
              Cancel
            </a>
          </p>
        </form>
      )}
      {mode === 'add' && programs.length === 0 && (
        <p>
          <a href="/payment-review-inboxes" role="button">
            Close
          </a>
        </p>
      )}
    </main>
  );
}
