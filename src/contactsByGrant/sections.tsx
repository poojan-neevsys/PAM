import type { CSSProperties, ReactNode } from 'react';
import type { FfrReportView, GrantNoteRecord } from '../contactStore';
import { formatStoredDate } from '../dataFreshness';
import { EMPTY_VALUE, orEmptyDash } from '../emptyValue';
import { formatDisplayDate, htmlToPlainText } from '../displayFormat';
import { NoItemsMessage, Pager } from '../Pager';
import type { GridPaging } from '../Pager';
import type { PostAwardAmendmentRow } from '../postAwardAmendments';
import type { NccRow } from '../ncc';
import { tabStyle } from '../FinancialSummaryView';
import { ModalFrame } from '../ModalFrame';
import { PAM_NOTE_TAG_MAX, PAM_NOTE_TEXT_MAX } from '../AddPamNoteDialog';

// AB#PAM-14, U-15.4 G-GDP-17 (AC2): the column headers of the Financial Report grid, in the Appian order (Report Status is right-aligned).
const FFR_HEADERS = [
  'Document Number',
  'Alerts',
  'Reporting Period',
  'Reporting Frequency',
  'Report Due Date',
  'Report Submit Date',
  'Agency Review Date',
  'Report Status',
];
const RIGHT_ALIGN: CSSProperties = { textAlign: 'right' };

// AB#ST-018, criteria 1-2 (FR-GDP-07) / AB#PAM-14, U-15.4 (G-GDP-15 to G-GDP-21): the SF-425 reports of the grant under the
// "Financial Report" title. The ACTIVE tab (default) lists the open reports and the submitted ones with an SF-425 alert; the
// ALL tab (?ffr=all) lists every report. Sorted by document number, descending (arrow shown). Dates show as yyyy-mm-dd text;
// an empty value shows an en dash. The footer shows the item count.
export function FfrReportsSection({
  grantId,
  reports,
  showAll,
  renderAlerts,
}: {
  grantId: number;
  reports: FfrReportView[];
  showAll: boolean;
  renderAlerts?: (alerts: string[]) => ReactNode;
}) {
  const openHref = `/grants/${grantId}?tab=info`;
  const allHref = `${openHref}&ffr=all`;
  const dateCell = (value: string): string => formatStoredDate(value) || EMPTY_VALUE;
  return (
    // AB#PAM-14, U-15.1 G-GDP-06 (AC4, AC5): a white card, collapsible with a chevron before the title.
    <details className="card card-collapsible" id="ffr-reports" open>
      {/* AB#PAM-14, U-15.4 G-GDP-15 (AC1): the card title is "Financial Report". */}
      <summary><h2 id="ffr-title">Financial Report</h2></summary>
      {/* AB#PAM-14, U-15.4 G-GDP-16 (AC1): the ACTIVE / ALL tabs, styled like the Financial Summary tabs. */}
      <nav aria-label="Financial Report filter" style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        <a href={openHref} aria-current={showAll ? undefined : 'true'} style={tabStyle(!showAll)}>ACTIVE</a>
        <a href={allHref} aria-current={showAll ? 'true' : undefined} style={tabStyle(showAll)}>ALL</a>
      </nav>
      {reports.length === 0 ? (
        <NoItemsMessage />
      ) : (
        <table>
          <caption>{showAll ? 'All Financial Report reports' : 'Active Financial Report reports'}</caption>
          <thead>
            <tr>
              {/* AB#PAM-14, U-15.4 G-GDP-19 (AC3): default sort Document Number descending, shown by a down arrow. */}
              <th scope="col" aria-sort="descending">
                {FFR_HEADERS[0]} <span aria-hidden="true">&#x2193;</span>
              </th>
              {FFR_HEADERS.slice(1, -1).map((h) => (
                <th scope="col" key={h}>{h}</th>
              ))}
              <th scope="col" style={RIGHT_ALIGN}>{FFR_HEADERS[FFR_HEADERS.length - 1]}</th>
            </tr>
          </thead>
          <tbody>
            {reports.map((r, i) => (
              <tr key={`${r.documentNumber}-${i}`}>
                <td>{orEmptyDash(r.documentNumber)}</td>
                <td>{renderAlerts ? renderAlerts(r.alerts) : (r.alerts.join(', ') || EMPTY_VALUE)}</td>
                {/* AB#R-50, criterion 3 (AC3): the reporting period as M/D/YYYY. */}
                <td>{formatDisplayDate(r.reportingPeriod)}</td>
                <td>{orEmptyDash(r.frequency)}</td>
                <td>{dateCell(r.dueDate)}</td>
                <td>{dateCell(r.submitDate)}</td>
                <td>{dateCell(r.agencyReviewDate)}</td>
                <td style={RIGHT_ALIGN}>{orEmptyDash(r.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {/* AB#PAM-14, U-15.4 G-GDP-21 (AC4): the footer count, bottom right, with the count in bold. */}
      <p style={RIGHT_ALIGN}><strong>{reports.length}</strong> items</p>
    </details>
  );
}

// AB#PAM-10, criterion 1 (FR-GDP-02): the PAM Notes of the grant, a collapsible card (open by default) with a table of the
// notes, newest first. Dates show as yyyy-mm-dd text; an empty value shows an en dash.
// AB#PAM-10, round 3 (correctness): `notes` is the page shown; the pager (with the total of all notes) reaches the others.
// AB#PAM-24, R-83 criterion 1: the GRANT tab (default) shows this grant's notes; the RECIPIENT tab (?notes=recipient) shows the
// notes of the grant's recipient (matched by UEI). Notes are not copied: `recipientNotes` is read from the recipient's own notes.
export function PamNotesSection({
  grantId,
  notes,
  total,
  paging,
  showRecipient,
  recipientNotes,
}: {
  grantId?: number;
  notes: GrantNoteRecord[];
  total?: number;
  paging?: GridPaging;
  showRecipient?: boolean;
  recipientNotes?: GrantNoteRecord[];
}) {
  const openHref = grantId === undefined ? undefined : `/grants/${grantId}?tab=info`;
  const recipientHref = openHref === undefined ? undefined : `${openHref}&notes=recipient`;
  const shown = showRecipient ? (recipientNotes ?? []) : notes;
  const caption = showRecipient ? 'PAM notes of the recipient' : 'PAM notes of the grant';
  return (
    // AB#PAM-14, U-15.1 G-GDP-06 (AC4, AC5): a white card, collapsible with a chevron before the title.
    <details id="pam-notes" className="card card-collapsible" open>
      <summary><h2 id="pam-notes-title">PAM Notes</h2></summary>
      {/* AB#PAM-24, R-83 criterion 1: the GRANT / RECIPIENT tabs, styled like the Financial Report tabs. */}
      {openHref !== undefined && (
        <nav aria-label="PAM Notes filter" style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
          <a href={openHref} aria-current={showRecipient ? undefined : 'true'} style={tabStyle(!showRecipient)}>GRANT</a>
          <a href={recipientHref} aria-current={showRecipient ? 'true' : undefined} style={tabStyle(!!showRecipient)}>RECIPIENT</a>
        </nav>
      )}
      {shown.length === 0 ? (
        <NoItemsMessage />
      ) : (
        <table>
          <caption>{caption}</caption>
          <thead>
            <tr>
              <th scope="col">Tag</th>
              <th scope="col">Note</th>
              <th scope="col">Created By</th>
              <th scope="col">Created On</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((n) => (
              <tr key={n.id}>
                <td>{orEmptyDash(n.tag)}</td>
                {/* AB#R-50, criterion 1 (AC1): the note as plain text with its line breaks (no stored HTML). */}
                <td style={{ whiteSpace: 'pre-line' }}>{htmlToPlainText(n.text) || EMPTY_VALUE}</td>
                <td>{orEmptyDash(n.createdBy)}</td>
                <td>{formatStoredDate(n.createdAt) || EMPTY_VALUE}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!showRecipient && paging !== undefined && total !== undefined && total > 0 && (
        <Pager idPrefix="pam-notes" label="PAM notes pages" total={total} {...paging} />
      )}
    </details>
  );
}

// AB#ST-019, criteria 1-2 (FR-GDP-08): the column headers of the Post-Award Amendments grid, in the specified order.
const PAA_HEADERS = ['Application Number', 'Alerts', 'PAA Type', 'Date Received', 'Days Since Received', 'Status', 'Substatus'];

// AB#ST-019, criteria 1-2 (FR-GDP-08): the Post-Award Amendments of the grant (Grant Information). Open items come first (rows
// are already ordered). The toggle (?paa=all) adds the completed items. Dates show as yyyy-mm-dd text; an empty value shows an
// en dash.
export function PostAwardAmendmentsSection({
  grantId,
  rows,
  showAll,
  renderAlerts,
}: {
  grantId: number;
  rows: PostAwardAmendmentRow[];
  showAll: boolean;
  renderAlerts?: (alerts: string[]) => ReactNode;
}) {
  const openHref = `/grants/${grantId}?tab=info`;
  const allHref = `${openHref}&paa=all`;
  return (
    // AB#PAM-14, U-15.1 G-GDP-06 (AC4, AC5): a white card, collapsible with a chevron before the title.
    <details className="card card-collapsible" id="paa" open>
      {/* AB#PAM-14, U-15.4 G-GDP-22 (AC7): the card title is "Post-Award Amendments (PAA)". */}
      <summary><h2 id="paa-title">Post-Award Amendments (PAA)</h2></summary>
      {/* AB#ST-019, criterion 2 / AB#PAM-14, U-15.4 G-GDP-22 (AC7): the "ALL" tab shows the completed items or returns to the open ones.
          The tab is navy filled in both views (Appian). */}
      <nav aria-label="Post-Award Amendments filter" style={{ marginBottom: 8 }}>
        <a id="paa-toggle" href={showAll ? openHref : allHref} aria-current={showAll ? 'true' : undefined} style={tabStyle(true)}>ALL</a>
      </nav>
      {rows.length === 0 ? (
        <NoItemsMessage />
      ) : (
        <table>
          <caption>{showAll ? 'All Post-Award Amendments' : 'Open Post-Award Amendments'}</caption>
          <thead>
            <tr>
              {PAA_HEADERS.map((h) => (
                <th scope="col" key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{orEmptyDash(r.applicationNumber)}</td>
                <td>{renderAlerts ? renderAlerts(r.alerts) : (r.alerts.join(', ') || EMPTY_VALUE)}</td>
                <td>{orEmptyDash(r.paaType)}</td>
                <td>{formatStoredDate(r.dateReceived) || EMPTY_VALUE}</td>
                <td>{r.daysSinceReceived === null ? EMPTY_VALUE : String(r.daysSinceReceived)}</td>
                <td>{orEmptyDash(r.status)}</td>
                <td>{orEmptyDash(r.substatus)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </details>
  );
}

// AB#PAM-24, R-83 criteria 2 and 4: the Add PAM Note to Selected Grants pop-up (the note pop-up of Home: note and Note Tag). It
// lists the chosen FAINs, each with an × that takes it off (the server re-draws the pop-up without it). SAVE adds the note to
// every grant listed and returns to the Grants page as it was (returnTo keeps the search, filters and page). Server-rendered.
export function AddGrantNotesDialog({
  grants,
  note,
  tag,
  returnTo,
  error,
}: {
  grants: { id: number; fain: string }[];
  note: string;
  tag: string;
  returnTo: string;
  error?: string;
}) {
  return (
    <ModalFrame titleId="gn-title" title="Add PAM Note to Selected Grants" closeHref={returnTo}>
      <form id="gn-form" method="post" action="/grants/note">
        <input type="hidden" name="returnTo" value={returnTo} />
        <p>
          <label htmlFor="gn-tag">Note Tag</label>
          <br />
          <input id="gn-tag" name="tag" maxLength={PAM_NOTE_TAG_MAX} defaultValue={tag} />
        </p>
        <p>
          <label htmlFor="gn-note">Note</label>
          <br />
          <textarea
            id="gn-note"
            name="note"
            rows={4}
            cols={50}
            maxLength={PAM_NOTE_TEXT_MAX}
            required
            defaultValue={note}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'gn-error' : undefined}
            autoFocus
          />
        </p>
        {error && (
          <p id="gn-error" role="alert">
            {error}
          </p>
        )}
        {/* The SAVE button comes first in the form, so pressing Enter in a field saves (not a ×). */}
        <footer className="modal-footer">
          <a href={returnTo} role="button">
            Cancel
          </a>
          <button id="gn-save" type="submit" formAction="/grants/note">
            SAVE
          </button>
        </footer>
        <p>Selected grants ({grants.length})</p>
        {grants.length === 0 ? (
          <p>No grants selected.</p>
        ) : (
          <ul>
            {grants.map((g) => (
              <li key={g.id}>
                {g.fain}{' '}
                <input type="hidden" name="sel" value={String(g.id)} />
                <button
                  type="submit"
                  name="remove"
                  value={String(g.id)}
                  formAction="/grants/note-selection"
                  formNoValidate
                  aria-label={`Remove FAIN ${g.fain} from the note`}
                  title="Remove"
                >
                  <span aria-hidden="true">×</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </form>
    </ModalFrame>
  );
}

// AB#ST-020, criteria 1-2 (FR-GDP-09): the column headers of the Non-Competing Continuations grid, in the specified order.
const NCC_HEADERS = ['Application Number', 'Alerts', 'Date Received', 'Days Since Received', 'Status', 'Substatus'];

// AB#ST-020, criteria 1-2 (FR-GDP-09): the Non-Competing Continuations of the grant (Grant Information). Open items come first
// (rows are already ordered). The toggle (?ncc=all) adds the completed items. Dates show as yyyy-mm-dd text; an empty value
// shows an en dash.
export function NccSection({
  grantId,
  rows,
  showAll,
  renderAlerts,
}: {
  grantId: number;
  rows: NccRow[];
  showAll: boolean;
  renderAlerts?: (alerts: string[]) => ReactNode;
}) {
  const openHref = `/grants/${grantId}?tab=info`;
  const allHref = `${openHref}&ncc=all`;
  return (
    // AB#PAM-14, U-15.1 G-GDP-06 (AC4): a white card with a navy title and grey rule (no chevron).
    <section aria-labelledby="ncc-title" id="ncc" className="card">
      <h2 id="ncc-title">Non-Competing Continuations</h2>
      {/* AB#ST-020, criterion 2: the toggle shows the completed items or hides them again. */}
      <p>
        <a id="ncc-toggle" href={showAll ? openHref : allHref}>{showAll ? 'Hide completed' : 'Show completed'}</a>
      </p>
      {rows.length === 0 ? (
        <NoItemsMessage />
      ) : (
        <table>
          <caption>{showAll ? 'All Non-Competing Continuations' : 'Open Non-Competing Continuations'}</caption>
          <thead>
            <tr>
              {NCC_HEADERS.map((h) => (
                <th scope="col" key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{orEmptyDash(r.applicationNumber)}</td>
                <td>{renderAlerts ? renderAlerts(r.alerts) : (r.alerts.join(', ') || EMPTY_VALUE)}</td>
                <td>{formatStoredDate(r.dateReceived) || EMPTY_VALUE}</td>
                <td>{r.daysSinceReceived === null ? EMPTY_VALUE : String(r.daysSinceReceived)}</td>
                <td>{orEmptyDash(r.status)}</td>
                <td>{orEmptyDash(r.substatus)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
