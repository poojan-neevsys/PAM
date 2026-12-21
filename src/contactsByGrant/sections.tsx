import type { ReactNode } from 'react';
import type { FfrReportView, GrantNoteRecord } from '../contactStore';
import { formatStoredDate } from '../dataFreshness';
import { EMPTY_VALUE, orEmptyDash } from '../emptyValue';
import { NoItemsMessage, Pager } from '../Pager';
import type { GridPaging } from '../Pager';
import type { PostAwardAmendmentRow } from '../postAwardAmendments';
import type { NccRow } from '../ncc';

// AB#ST-018, criteria 1-2 (FR-GDP-07): the column headers of the SF-425 reports grid, in the specified order.
const FFR_HEADERS = [
  'Document Number',
  'Alerts',
  'Report Type (SF-425)',
  'Reporting Period',
  'Frequency',
  'Due Date',
  'Submit Date',
  'Agency Review Date',
  'Status',
];

// AB#ST-018, criteria 1-2 (FR-GDP-07): the SF-425 reports of the grant (Grant Information). The grid shows the open reports
// (not yet submitted). The "All" toggle (?ffr=all) adds the past (submitted) reports. Dates show as yyyy-mm-dd text; an
// empty value shows an en dash.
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
      <summary><h2 id="ffr-title">SF-425 Financial Reports</h2></summary>
      <nav aria-label="Which SF-425 reports to show">
        <a href={openHref} aria-current={showAll ? undefined : 'true'}>Open</a>{' '}
        <a href={allHref} aria-current={showAll ? 'true' : undefined}>All</a>
      </nav>
      {reports.length === 0 ? (
        <NoItemsMessage />
      ) : (
        <table>
          <caption>{showAll ? 'All SF-425 reports' : 'Open SF-425 reports'}</caption>
          <thead>
            <tr>
              {FFR_HEADERS.map((h) => (
                <th scope="col" key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {reports.map((r, i) => (
              <tr key={`${r.documentNumber}-${i}`}>
                <td>{orEmptyDash(r.documentNumber)}</td>
                <td>{renderAlerts ? renderAlerts(r.alerts) : (r.alerts.join(', ') || EMPTY_VALUE)}</td>
                <td>SF-425</td>
                <td>{orEmptyDash(r.reportingPeriod)}</td>
                <td>{orEmptyDash(r.frequency)}</td>
                <td>{dateCell(r.dueDate)}</td>
                <td>{dateCell(r.submitDate)}</td>
                <td>{dateCell(r.agencyReviewDate)}</td>
                <td>{orEmptyDash(r.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </details>
  );
}

// AB#PAM-10, criterion 1 (FR-GDP-02): the PAM Notes of the grant, a collapsible card (open by default) with a table of the
// notes, newest first. Dates show as yyyy-mm-dd text; an empty value shows an en dash.
// AB#PAM-10, round 3 (correctness): `notes` is the page shown; the pager (with the total of all notes) reaches the others.
export function PamNotesSection({ notes, total, paging }: { notes: GrantNoteRecord[]; total?: number; paging?: GridPaging }) {
  return (
    // AB#PAM-14, U-15.1 G-GDP-06 (AC4, AC5): a white card, collapsible with a chevron before the title.
    <details id="pam-notes" className="card card-collapsible" open>
      <summary><h2 id="pam-notes-title">PAM Notes</h2></summary>
      {notes.length === 0 ? (
        <NoItemsMessage />
      ) : (
        <table>
          <caption>PAM notes of the grant</caption>
          <thead>
            <tr>
              <th scope="col">Tag</th>
              <th scope="col">Note</th>
              <th scope="col">Created By</th>
              <th scope="col">Created On</th>
            </tr>
          </thead>
          <tbody>
            {notes.map((n) => (
              <tr key={n.id}>
                <td>{orEmptyDash(n.tag)}</td>
                <td>{orEmptyDash(n.text)}</td>
                <td>{orEmptyDash(n.createdBy)}</td>
                <td>{formatStoredDate(n.createdAt) || EMPTY_VALUE}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {paging !== undefined && total !== undefined && total > 0 && (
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
      <summary><h2 id="paa-title">Post-Award Amendments</h2></summary>
      {/* AB#ST-019, criterion 2: the toggle shows the completed items or hides them again. */}
      <p>
        <a id="paa-toggle" href={showAll ? openHref : allHref}>{showAll ? 'Hide completed' : 'Show completed'}</a>
      </p>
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
