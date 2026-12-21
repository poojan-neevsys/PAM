import type { CSSProperties } from 'react';
import type { Assignment, GrantRow } from '../contactStore';
import { isAssignmentEditEnabled, isContactEditEnabled } from '../featureFlags';
import { formatStoredDate } from '../dataFreshness';
import { EMPTY_VALUE, orEmptyDash } from '../emptyValue';
import { NoItemsMessage } from '../Pager';
import { FilterIconButtons, FilterSearchBox } from '../gridControls';
import { EmailLink } from '../EmailLink';
import { ContactLink } from '../RecordLinks';
import { assignmentRoleLabel } from './filters';
import { ITEM_COUNT_STYLE } from './types';

// AB#PAM-14, U-09.4 G-CON-27 (AC2): the Assignments panel's Name link is #336A90 and opens Contact Detail.
export const ASSIGNMENT_NAME_LINK_STYLE: CSSProperties = { color: '#336A90' };
// AB#PAM-14, U-09.4 G-CON-28 (AC3): the Assignments panel's Email link is a mailto link, #336A90 with a dotted underline.
export const ASSIGNMENT_EMAIL_LINK_STYLE: CSSProperties = { color: '#336A90', textDecoration: 'underline dotted' };
// AB#PAM-14, U-09.4 G-CON-25 (AC1): the panel toolbar is one row: the search box and SEARCH, then the icon buttons at the right.
export const ASSIGNMENTS_TOOLBAR_STYLE: CSSProperties = {
  display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 6,
};

// The Assignments pop-out panel of the selected grant. Shared by By Grant and the record pages (AB#ST-010, criterion 2).
// closeHref is the page the Close link returns to (the same filters, without the selected grant).
export function AssignmentsPanel({
  selected,
  assignments,
  selectedUpdatedAt,
  closeHref,
  showActions = true,
  panelHref,
  keyword = '',
}: {
  selected: GrantRow;
  assignments: Assignment[];
  selectedUpdatedAt: string;
  closeHref: string;
  // AB#ST-012: Grant Detail shows these actions in its header instead, so the panel leaves them out there.
  showActions?: boolean;
  // AB#PAM-10, criterion 7: the grid's URL with this grant selected (the panel's search form and Refresh keep it).
  panelHref?: string;
  // AB#PAM-10, criterion 7: the panel's own keyword search (name, role, phone or email).
  keyword?: string;
}) {
  const needle = keyword.trim().toLowerCase();
  const shownAssignments = needle === ''
    ? assignments
    : assignments.filter((a) =>
        [a.name, assignmentRoleLabel(a.role), a.phone, a.email].some((v) => (v ?? '').toLowerCase().includes(needle)));
  // The search form keeps the grid's own parameters (filters, grant, page) as hidden fields.
  const panelPath = (panelHref ?? '').split('?')[0];
  const panelParams = Array.from(new URLSearchParams((panelHref ?? '').split('?')[1] ?? '').entries());
  // AB#PAM-10, criterion 7: the export holds the rows the panel shows for its search (aq), not every assignment.
  const exportHref = `/grants/${selected.id}/export${keyword.trim() === '' ? '' : `?${new URLSearchParams({ aq: keyword }).toString()}`}`;
  return (
    <aside role="dialog" aria-labelledby="assignments-title" id="assignments-panel">
      <CloseIconLink href={closeHref} />
      {/* AB#ST-022, AC1 (FR-UI-08, 10-13 spec): the panel is titled "Assignments". */}
      <h2 id="assignments-title">Assignments</h2>
      {/* AB#ST-007, criterion 2: the Last Updated date of the grant record (yyyy-mm-dd). */}
      <p>Last Updated: {formatStoredDate(selectedUpdatedAt) || 'Not available'}</p>
      {showActions && <GrantActionLinks grant={selected} />}
      {/* AB#PAM-10, criterion 7: the export holds the rows the panel shows for its search (aq), not every assignment. */}
      {/* AB#PAM-14, U-09.4 G-CON-25 (AC1): one toolbar row: the search and SEARCH, then the Export, Saved filters and Refresh icons.
          AB#PAM-10, criterion 7: the panel's keyword search and Refresh (the grid's own URL with this grant selected). */}
      {/* The toolbar is one form in every panel state; Refresh is shown only when the grid's URL is given (panelHref). */}
      <form method="get" action={panelPath} aria-label="Search assignments" style={ASSIGNMENTS_TOOLBAR_STYLE}>
        {panelParams.map(([k, v], i) => (
          <input key={`${i}-${k}`} type="hidden" name={k} value={v} />
        ))}
        <FilterSearchBox id="assignments-q" name="aq" value={keyword} />
        <FilterIconButtons
          idPrefix="assignments"
          exportHref={exportHref}
          exportLabel="Export assignments"
          savedFiltersHref="/saved-filters"
          refreshHref={panelHref}
        />
      </form>
      {/* AB#ST-022, AC1 (10-13 spec, From BY GRANT): the columns are Name, Phone, Email, Role. */}
      <table>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Phone</th>
            <th scope="col">Email</th>
            <th scope="col">Role</th>
            {/* AB#PAM-10, criterion 7: the start and end dates of each assignment. */}
            <th scope="col">Start Date</th>
            <th scope="col">End Date</th>
          </tr>
        </thead>
        <tbody>
          {shownAssignments.map((a, i) => (
            <tr key={i}>
              {/* AB#PAM-14, U-09.4 G-CON-27 / G-CON-28: the Name links to Contact Detail; the Email is a mailto link. */}
              <td>
                {a.name.trim() === '' ? EMPTY_VALUE : (
                  <ContactLink name={a.name} email={a.email ?? ''} role={a.role} style={ASSIGNMENT_NAME_LINK_STYLE} />
                )}
              </td>
              <td>{orEmptyDash(a.phone)}</td>
              <td>
                {(a.email ?? '').trim() === '' ? EMPTY_VALUE : <EmailLink address={a.email} style={ASSIGNMENT_EMAIL_LINK_STYLE} />}
              </td>
              <td>{orEmptyDash(assignmentRoleLabel(a.role))}</td>
              <td>{formatStoredDate(a.startDate) || EMPTY_VALUE}</td>
              <td>{formatStoredDate(a.endDate) || EMPTY_VALUE}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* MSG-07 / ST-009, criterion 1: an assignments grid with no rows shows "No items available". */}
      {shownAssignments.length === 0 && <NoItemsMessage />}
      {/* 10-13 spec: the item count sits bottom right. AB#PAM-12, AC3: the class marks it as the grid's count, so the shared grid
          script (layout.ts) does not print a second count under the table. */}
      {shownAssignments.length > 0 && <p className="grid-count" style={ITEM_COUNT_STYLE}><strong>{shownAssignments.length}</strong> items</p>}
    </aside>
  );
}

// AB#ST-021, criteria 1-2 (FR-UI-08): the Contacts views tabs, BY GRANT, BY RECIPIENT and BY CONTACT, drawn in place of the sidebar
// links on every Contacts page. The tab of the current page is marked with aria-current.
export function ContactsViewTabs({ current }: { current: 'grant' | 'recipient' | 'contact' }) {
  const tabs: { key: 'grant' | 'recipient' | 'contact'; label: string; href: string }[] = [
    { key: 'grant', label: 'By Grant', href: '/contacts-by-grant' },
    { key: 'recipient', label: 'By Recipient', href: '/contacts-by-recipient' },
    { key: 'contact', label: 'By Contact', href: '/contacts-by-contact' },
  ];
  return (
    <nav className="view-tabs" aria-label="Contacts views">
      {tabs.map((t) => (
        <a
          key={t.key}
          href={t.href}
          className={current === t.key ? 'active' : undefined}
          aria-current={current === t.key ? 'page' : undefined}
        >
          {t.label}
        </a>
      ))}
    </nav>
  );
}

// AB#ST-012, criteria 1-2 (00-shared.md Side panel): the close icon (square with x) above the panel's top-right corner. A link to
// closeHref, so it closes the panel with the keyboard too; it is named "Close".
export function CloseIconLink({ href }: { href: string }) {
  return (
    <a href={href} className="panel-close" aria-label="Close" title="Close">
      <svg aria-hidden="true" focusable="false" width="10" height="10" viewBox="0 0 10 10">
        <path d="M1 1L9 9M9 1L1 9" stroke="currentColor" strokeWidth="1.5" fill="none" />
      </svg>
    </a>
  );
}

// AB#PAM-10, round 2: the Grant Detail page header (title left, action links top right).
export const DETAIL_HEADER_STYLE = { display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem' } as const;

export const DETAIL_ACTIONS_STYLE = { marginLeft: 'auto', textAlign: 'right' } as const;

// The action links of the selected grant (Add Recipient Contact, Edit Grantor Assignment, Send Email), each only when its
// feature is on or it applies to the grant.
export function GrantActionLinks({ grant }: { grant: GrantRow }) {
  return (
    <>
      {isContactEditEnabled() && (
        <>
          <a href={`/recipient-contacts/new?grant=${grant.id}`}>Add Recipient Contact</a>{' '}
        </>
      )}
      {isAssignmentEditEnabled() && grant.gsModule === 'MGM' && (
        <>
          <a href={`/grants/${grant.id}/edit-assignment`}>Edit Grantor Assignment</a>{' '}
        </>
      )}
      {/* AB#PAM-14, U-01 G-GDP-03 (AC9): SEND EMAIL is a white button with a navy border; hover adds a light shadow. */}
      <a href={`/send-email?grant=${grant.id}`} className="btn-outline btn-outline-brand">SEND EMAIL</a>{' '}
    </>
  );
}
