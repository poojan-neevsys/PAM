import type { ReactNode } from 'react';
import { MAX_INBOX_EMAIL_ROWS } from './paymentReviewInbox';
import type { PaymentReviewInboxGroup } from './paymentReviewInbox';
import { ModalFrame } from './ModalFrame';
import { Pager } from './Pager';
import type { GridPaging } from './Pager';
import { GridFilterSelect } from './gridControls';
import type { GridFilterOption } from './gridControls';

// AB#ST-008 (FR-MGT-08, PF-07) / AB#ST-031 (BR-MPA-80) / AB#P-12b (FR-MGT-05 to FR-MGT-08): the Payment Review Inboxes page,
// the All Payment Review Inboxes grid and the Add Inbox and Update Inbox Address forms. Server-rendered: every value is
// rendered by React (escaped); no raw HTML is used.

export interface PaymentReviewInboxesProps {
  // AB#ST-008, criterion 1: one group per grant program (the current page), with its active owner emails.
  groups: PaymentReviewInboxGroup[];
  // Status message after a change ("" when none).
  notice: string;
  // AB#ST-024, criterion 1 (PERM-09): false for a viewer who is not FEATURE_MPA_ROUTING; the Add and Update controls are not
  // shown. The server refuses the change pages and the save action for them anyway.
  canChange?: boolean;
  // AB#P-12b, keyword search: the keyword currently applied ("" when none).
  query?: string;
  // AB#P-12b, criterion 4 (FR-GRID-03): the paging of the grid and the number of programs in total (the pager is not shown
  // when paging is not given).
  paging?: GridPaging;
  total?: number;
  // AB#R-75, criteria 1-3: the GRANT PROGRAM filter: the programs picked (none = not applied) and the choices, "CODE - NAME",
  // sorted A to Z, only the programs in the list.
  programs?: string[];
  programOptions?: GridFilterOption[];
  // AB#PAM-14, G-MGT-40 / AC4: the grant program codes keyed by program name (see grantProgramCodesByName).
  codes?: ReadonlyMap<string, string>;
  // AB#PAM-14, G-MGT-43 / AC1: the Add Inbox or Update Inbox Address dialog, shown as a modal over the grid (none when absent).
  dialog?: ReactNode;
}

// AB#PAM-14, G-MGT-42: the pencil-square icon of the edit button (Bootstrap pencil-square, MIT), drawn as SVG.
function PencilSquareIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="currentColor">
      <path d="M15.502 1.94a.5.5 0 0 1 0 .706L14.459 3.69l-2-2L13.502.646a.5.5 0 0 1 .707 0l1.293 1.293zm-1.75 2.456-2-2L4.939 9.21a.5.5 0 0 0-.121.196l-.805 2.414a.25.25 0 0 0 .316.316l2.414-.805a.5.5 0 0 0 .196-.12l6.813-6.814z" />
      <path d="M1 13.5A1.5 1.5 0 0 0 2.5 15h11a1.5 1.5 0 0 0 1.5-1.5v-6a.5.5 0 0 0-1 0v6a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5v-11a.5.5 0 0 1 .5-.5H9a.5.5 0 0 0 0-1H2.5A1.5 1.5 0 0 0 1 2.5z" />
    </svg>
  );
}

// AB#PAM-14, G-MGT-46 / AC6: the plus-circle icon of the Add New Email link (Bootstrap plus-circle, MIT), drawn as SVG.
function PlusCircleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="currentColor">
      <path d="M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14m0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16" />
      <path d="M8 4a.5.5 0 0 1 .5.5v3h3a.5.5 0 0 1 0 1h-3v3a.5.5 0 0 1-1 0v-3h-3a.5.5 0 0 1 0-1h3v-3A.5.5 0 0 1 8 4" />
    </svg>
  );
}

// AB#PAM-14, G-MGT-40 / AC4: the Grant Program value shown in the grid, "CODE - NAME" in uppercase. The stored value is the
// plain name; the code comes from codes (keyed by name). Without a code the uppercase name is shown.
export function grantProgramLabel(value: string, codes: ReadonlyMap<string, string> = new Map()): string {
  const code = codes.get(value);
  return (code !== undefined ? `${code} - ${value}` : value).toUpperCase();
}

// AB#P-12b, criterion 1: the grid of grant programs and owner emails, with keyword search, filter, refresh and an edit icon per row.
export function PaymentReviewInboxes({ groups, notice, canChange = true, query = '', paging, total, programs = [], programOptions = [], codes = new Map(), dialog }: PaymentReviewInboxesProps) {
  return (
    <main>
      {/* AB#PAM-14, U-01 G-MGT-36 (AC7-style button): the add button sits at the top right, on the title row. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem' }}>
        <h1 style={{ margin: 0 }}>Payment Review Inboxes</h1>
        {canChange && (
          <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
            <a href="/payment-review-inboxes?add=1" role="button">
              ADD GRANT PROGRAM ROUTING
            </a>
          </div>
        )}
      </div>
      {notice !== '' && <p role="status">{notice}</p>}
      {/* AB#PAM-14, G-MGT-37 / AC1: the All Payment Review Inboxes grid sits on a white card. */}
      <section
        aria-labelledby="pri-grid-title"
        style={{ background: '#FFFFFF', border: '1px solid #D4D4D4', borderRadius: '4px', padding: '1rem', marginTop: '1rem' }}
      >
        <h2 id="pri-grid-title">All Payment Review Inboxes</h2>
        {/* AB#PAM-14, G-MGT-38 / AC2: keyword search and GRANT PROGRAM filter (GET, filtered in SQL), SEARCH, then Saved filters
            and Refresh at the right. No Export. */}
        <form method="get" action="/payment-review-inboxes" role="search" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
          <label htmlFor="pri-search">Search</label>
          <input id="pri-search" name="q" type="search" defaultValue={query} placeholder="Search using keywords..." />
          {/* AB#R-75, criteria 1-3: GRANT PROGRAM is the shared checklist filter (search field, checkmarks); picking applies at once. */}
          <GridFilterSelect
            id="pri-program"
            name="program"
            label="Grant Program"
            options={programOptions}
            multiple
            search
            selected={programs}
          />
          <button type="submit">SEARCH</button>
          <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: '0.75rem', alignItems: 'center' }}>
            <a href="/saved-filters">Saved filters</a>
            <a href="/payment-review-inboxes" title="Refresh" aria-label="Refresh the Payment Review Inboxes">
              <span aria-hidden="true">{'↻'}</span>
            </a>
          </span>
        </form>
        {groups.length === 0 ? (
          <p>{query.trim() !== '' ? 'No Payment Review Inboxes match this search.' : 'No Payment Review Inboxes are active.'}</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col">Grant Program</th>
                <th scope="col">Payment Review Inbox</th>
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
                  <th scope="row">{grantProgramLabel(g.grantProgram, codes)}</th>
                  <td>
                    {/* AB#P-12b, criterion 1: owner emails one per line. */}
                    {g.emails.map((e) => (
                      <div key={e}>{e}</div>
                    ))}
                  </td>
                  {canChange && (
                    <td>
                      {/* AB#P-12b, criterion 2 / AB#PAM-14, G-MGT-42 / AC6: the pencil-square icon opens the update form for this program. */}
                      <a
                        href={`/payment-review-inboxes?edit=${encodeURIComponent(g.grantProgram)}`}
                        title="Update this Grant Program Routing"
                        aria-label={`Update this Grant Program Routing for ${grantProgramLabel(g.grantProgram, codes)}`}
                      >
                        <PencilSquareIcon />
                      </a>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {/* AB#P-12b, criterion 4 (FR-GRID-03): paging in SQL; first, previous, next, last and rows per page. */}
        {paging !== undefined && groups.length > 0 && (
          <Pager
            idPrefix="pri"
            label="Payment Review Inboxes pages"
            total={total ?? groups.length}
            win={paging.win}
            pageSize={paging.pageSize}
            formAction={paging.formAction}
            hrefFor={paging.hrefFor}
            keep={paging.keep}
          />
        )}
      </section>
      {dialog}
    </main>
  );
}

export interface GrantProgramRoutingFormProps {
  mode: 'add' | 'edit';
  // add: the grant programs with no active inbox (the only programs listed). edit: not used.
  programs: string[];
  // edit: the grant program being updated (shown, not changed). add: the program chosen ("" when none).
  program: string;
  // One entry per owner email row.
  emails: string[];
  // Field errors keyed by grantProgram, form, or email-<row index>.
  errors: Record<string, string>;
}

// The page the dialogs close back to (the grid).
const GRID_HREF = '/payment-review-inboxes';

// AB#PAM-14, G-MGT-43 (AC1, AC2), G-MGT-44 (AC3), G-MGT-45 (AC4, AC5), G-MGT-46 (AC6), G-MGT-47 (AC7): the Add Inbox and
// Update Inbox Address dialogs, as modals over the grid. Each Save, Add New Email and remove posts to
// /payment-review-inboxes/save with a named step; the server re-renders the grid with the dialog.
export function GrantProgramRoutingForm({ mode, programs, program, emails, errors }: GrantProgramRoutingFormProps) {
  const title = mode === 'add' ? 'Add Inbox' : 'Update Inbox Address';
  const programError = errors.grantProgram;
  const formError = errors.form;
  const firstEmailError = emails.findIndex((_, i) => errors[`email-${i}`] !== undefined);
  const noPrograms = mode === 'add' && programs.length === 0;
  return (
    <ModalFrame titleId="pri-dialog-title" title={title} closeHref={GRID_HREF}>
      {formError !== undefined && (
        <p role="alert" id="pri-form-error">
          {formError}
        </p>
      )}
      {noPrograms ? (
        <p>Every grant program already has an active Payment Review Inbox.</p>
      ) : (
        <form method="post" action="/payment-review-inboxes/save" noValidate>
          <input type="hidden" name="mode" value={mode} />
          {/* Pressing Enter in a field submits Save, not Add New Email or a remove button. */}
          <button type="submit" name="step" value="save" className="visually-hidden" tabIndex={-1}>
            Save
          </button>
          {mode === 'add' ? (
            <p>
              <label htmlFor="pri-program">Grant Program *</label>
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
                <option value="">Select Grant Program</option>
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
            // AB#PAM-14, G-MGT-44 / AC3: the "Grant Program" label is bold; the program name is in normal weight.
            <p>
              <strong>Grant Program</strong>
              <br />
              {program}
              <input type="hidden" name="grantProgram" value={program} />
            </p>
          )}
          {/* AB#PAM-14, G-MGT-45 / AC4-AC5: a table with the header "Email"; one text box per row and a red × in its own column.
              No per-row labels, hint or row-limit text. The box is named by its row through aria-label. */}
          <table>
            <thead>
              <tr>
                <th scope="col" id="pri-email-header">Email</th>
                <th scope="col">
                  <span className="visually-hidden">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {emails.map((email, i) => {
                const rowError = errors[`email-${i}`];
                return (
                  <tr key={i}>
                    <td>
                      <input
                        id={`pri-email-${i}`}
                        name="email"
                        type="email"
                        aria-labelledby="pri-email-header"
                        defaultValue={email}
                        aria-invalid={rowError !== undefined ? true : undefined}
                        aria-describedby={rowError !== undefined ? `pri-email-${i}-error` : undefined}
                        autoFocus={i === firstEmailError && programError === undefined}
                      />
                      {rowError !== undefined && (
                        <span id={`pri-email-${i}-error`} role="alert">
                          {' '}
                          {rowError}
                        </span>
                      )}
                    </td>
                    <td>
                      {/* AB#PAM-14, G-MGT-45 / AC4: the red × removes this email, in its own right column, on every row. */}
                      <button type="submit" name="step" value={`remove:${i}`} title={`Remove email ${i + 1}`}>
                        <span aria-hidden="true" style={{ color: 'red' }}>
                          {'✕'}
                        </span>
                        <span className="visually-hidden"> Remove email {i + 1}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {/* AB#PAM-14, G-MGT-46 / AC6: "+ Add New Email" is a link with a plus-circle icon under the rows. It posts the add-row
              step (the form keeps the typed values), so it is a submit control with the link role. It is disabled when the row
              limit is reached (the server keeps the rows as they are too). */}
          <p>
            <button
              type="submit"
              name="step"
              value="add-email"
              role="link"
              disabled={emails.length >= MAX_INBOX_EMAIL_ROWS}
              style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer', font: 'inherit', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <PlusCircleIcon />
              <span>Add New Email</span>
            </button>
          </p>
          {/* AB#PAM-14, G-MGT-43 / AC2: CANCEL (outlined) at the left and SAVE (navy) at the right, under a rule. */}
          <footer className="modal-footer">
            <a href={GRID_HREF} role="button">
              CANCEL
            </a>
            <button type="submit" name="step" value="save">
              SAVE
            </button>
          </footer>
        </form>
      )}
      {noPrograms && (
        <footer className="modal-footer">
          <a href={GRID_HREF} role="button">
            CANCEL
          </a>
        </footer>
      )}
    </ModalFrame>
  );
}
