import type { ReactNode } from 'react';
import type { ContactDetail as Detail } from './contactStore';
import { isContactEditEnabled } from './featureFlags';
import { EmailLink } from './EmailLink';
import { FainLink, RecipientLinks } from './RecordLinks';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { LOAD_MORE_STEP, LoadMore } from './Pager';
import { assignmentRoleLabel } from './contactsByGrant/filters';
import { formatDisplayDate, formatDisplayDateTime } from './displayFormat';
import { displayContactName } from './stores/contactModel';
import { FilterIconButtons, FilterRows, FilterSearchBox } from './gridControls';

export interface ContactDetailProps {
  detail: Detail;
  scope?: 'active' | 'all';
  grantor?: boolean;
  // AB#R-59, criterion 3: the search text of both lists (the rows already narrowed by arrangeContactDetail).
  q?: string;
  // AB#ST-013, AC4: the rows requested so far by each Load More list (the first step when not given).
  assignmentLimit?: number;
  associationLimit?: number;
  // AB#ST-014, criterion 2: when the server passes only the rows of the requested steps, these are the full counts.
  assignmentTotal?: number;
  associationTotal?: number;
  // AB#R-85, criteria 1 and 5: the contact is inactive (deleted, kept in the database).
  inactive?: boolean;
}

// AB#R-59, criteria 3 and 5-6: the rows sorted by Role (the Appian label) and narrowed by the search text. Used by the route before
// the Load More steps are cut, so the rows shown and the totals agree.
export function arrangeContactDetail(detail: Detail, q: string): Detail {
  const term = q.trim().toLowerCase();
  const byRole = <T extends { role: string }>(rows: T[]): T[] =>
    [...rows].sort((x, y) => assignmentRoleLabel(x.role).localeCompare(assignmentRoleLabel(y.role)));
  const matches = (...values: string[]) => term === '' || values.some((v) => v.toLowerCase().includes(term));
  return {
    ...detail,
    assignments: byRole(detail.assignments).filter((a) =>
      matches(assignmentRoleLabel(a.role), a.fain, a.projectPeriod, a.pmsStatus, a.status, a.source)),
    grantAssociations: byRole(detail.grantAssociations).filter((g) =>
      matches(assignmentRoleLabel(g.role), g.fain, g.projectPeriod, g.pmsStatus, g.source)),
  };
}

// AB#R-59, criterion 2: four columns; each label is bold and sits above its value.
const SUMMARY_GRID_STYLE = { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '12px 16px', margin: 0 };
const SUMMARY_LABEL_STYLE = { margin: 0, fontWeight: 700 };
const SUMMARY_VALUE_STYLE = { margin: 0 };
// AB#R-59, criterion 3: Edit is an outlined button.
const EDIT_BUTTON_STYLE = {
  background: '#FFFFFF', border: '1px solid #264A64', color: '#264A64', padding: '4px 14px', fontFamily: 'inherit',
  fontSize: 12, fontWeight: 700, cursor: 'pointer',
};

// ST-005 AC1-AC3: recipient Contact Detail. ST-006 AC1: grantor variant.
export function ContactDetail({
  detail, scope = 'active', grantor = false, q = '', assignmentLimit = LOAD_MORE_STEP, associationLimit = LOAD_MORE_STEP,
  assignmentTotal, associationTotal, inactive = false,
}: ContactDetailProps) {
  // AB#ST-008, criterion 1: empty values on the detail card show an en dash.
  const dash = (v: string) => orEmptyDash(v);
  // AB#R-85, criterion 1: DELETE shows only when the Source is PAM (the server checks it again).
  const pamSourced = detail.sources.length > 0 && detail.sources.every((s) => s === 'PAM');
  const assignTotal = assignmentTotal ?? detail.assignments.length;
  const assocTotal = associationTotal ?? detail.grantAssociations.length;
  // AB#ST-013, AC4: each list shows its requested rows (stopping at the total); Load More asks for the next step.
  const assignShown = Math.min(assignmentLimit, assignTotal);
  const assocShown = Math.min(associationLimit, assocTotal);
  // AB#R-59, criterion 3: the search text travels with every link of the page (tabs, Load More, Refresh).
  const pageHref = (s: 'active' | 'all', assign: number, assoc: number, term: string) => {
    const p = new URLSearchParams({ name: detail.name, email: detail.email, scope: s });
    if (grantor) p.set('type', 'grantor');
    if (term !== '') p.set('q', term);
    p.set('assignLimit', String(assign));
    p.set('assocLimit', String(assoc));
    return `/contact-detail?${p.toString()}`;
  };
  const detailHref = (assign: number, assoc: number) => pageHref(scope, assign, assoc, q);
  // AB#PAM-14, G-CDP-08: the ACTIVE / ALL tabs are links to the same Contact Detail with the other scope.
  const scopeHref = (s: 'active' | 'all') => pageHref(s, assignmentLimit, associationLimit, q);

  // AB#R-59, criterion 1: "Name | email"; a system-id name shows the email (see displayContactName); no email shows the name alone.
  const shownName = displayContactName(detail.name, detail.email).trim();
  const shownEmail = detail.email.trim();
  const title = shownEmail !== '' && shownName !== shownEmail
    ? [shownName, shownEmail].filter((s) => s !== '').join(' | ')
    : shownName || shownEmail;

  const field = (label: string, value: ReactNode) => (
    <div>
      <dt style={SUMMARY_LABEL_STYLE}>{label}</dt>
      <dd style={SUMMARY_VALUE_STYLE}>{value}</dd>
    </div>
  );

  // AB#R-59, criteria 3 and 5-6: the search box and icon group above each list (the search submits this page).
  const listControls = (idPrefix: string) => (
    <form method="get" action="/contact-detail" aria-label={`${idPrefix === 'assign' ? 'Primary Assignments' : 'Grant Associations'} search`}>
      <input type="hidden" name="name" value={detail.name} />
      <input type="hidden" name="email" value={detail.email} />
      <input type="hidden" name="scope" value={scope} />
      {grantor && <input type="hidden" name="type" value="grantor" />}
      <FilterRows
        columns={1}
        cells={[<FilterSearchBox key="search" id={`${idPrefix}-search`} name="q" value={q} />]}
        icons={
          <FilterIconButtons
            idPrefix={idPrefix}
            refreshHref={detailHref(assignShown, assocShown)}
            clearHref={pageHref(scope, assignShown, assocShown, '')}
          />
        }
      />
    </form>
  );

  return (
    <main>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        {/* AB#R-59, criterion 1: the title is the name and email. */}
        <h1 style={{ margin: 0 }}>{dash(title)}</h1>
        {/* AB#R-59, criterion 3 and AB#PAM-14, G-CDP-04 (AC4): Edit is shown only while pam.feature.contactEdit is on (FR-CON-00, PERM-15). */}
        {!grantor && isContactEditEnabled() && (
          <form method="get" action="/recipient-contacts/edit">
            <input type="hidden" name="name" value={detail.name} />
            <input type="hidden" name="email" value={detail.email} />
            <button type="submit" style={EDIT_BUTTON_STYLE}>Edit</button>
          </form>
        )}
        {/* AB#R-85, criteria 1 and 5: DELETE (furthest right) only for a PAM contact; RESTORE for an inactive one. Same edit switch. */}
        {!grantor && isContactEditEnabled() && inactive && (
          <form method="post" action="/recipient-contacts/restore">
            <input type="hidden" name="name" value={detail.name} />
            <input type="hidden" name="email" value={detail.email} />
            <button type="submit" style={EDIT_BUTTON_STYLE}>Restore</button>
          </form>
        )}
        {!grantor && isContactEditEnabled() && !inactive && pamSourced && (
          <form method="get" action="/recipient-contacts/delete">
            <input type="hidden" name="name" value={detail.name} />
            <input type="hidden" name="email" value={detail.email} />
            {/* AB#R-85, criterion 2: DELETE opens the "Delete Contact" pop-up (a dialog, reached through the confirm route). */}
            <button type="submit" style={EDIT_BUTTON_STYLE} aria-haspopup="dialog">Delete</button>
          </form>
        )}
      </div>
      {/* AB#PAM-14, G-CDP-09 (AC9): each card is a white .card section on the grey page. */}
      <section className="card" aria-labelledby="summary-h">
        <h2 id="summary-h">Contact Summary</h2>
        {/* AB#R-59, criterion 2: Row 1 Job Title, Recipients, Department, Source; Row 2 Email, Phone; then Last Updated. */}
        <dl style={SUMMARY_GRID_STYLE}>
          {field('Job Title', dash(detail.jobTitle))}
          {/* AB#ST-003, criterion 6: each recipient name opens Recipient Detail. */}
          {field('Recipients', detail.recipients.length === 0 ? EMPTY_VALUE : <RecipientLinks names={detail.recipients} />)}
          {field('Department', dash(detail.departments.join(', ')))}
          {field('Source', dash(detail.sources.join(', ')))}
          {field('Email', detail.email.trim() === '' ? EMPTY_VALUE : <EmailLink address={detail.email} />)}
          {field('Phone', dash(detail.phone))}
          {/* AB#PAM-14, G-CDP-07: Last Updated as a date-time, M/D/YYYY h:mm AM/PM. */}
          {field('Last Updated', formatDisplayDateTime(detail.lastUpdated))}
        </dl>
      </section>
      {/* AB#R-59, criterion 4: the Comment card shows only when there is a comment. ST-006 AC1: grantor detail has no Comment card. */}
      {!grantor && detail.comment.trim() !== '' && (
        <section className="card" aria-labelledby="comment-h">
          <h2 id="comment-h">Comment</h2>
          {/* AB#PAM-14, G-CDP-03: the stored comment of the contact. */}
          <p>{detail.comment}</p>
        </section>
      )}
      <section className="card" aria-labelledby="assign-h">
        <h2 id="assign-h">Primary Assignments</h2>
        {/* AB#PAM-14, G-CDP-08: grid-level ACTIVE / ALL tabs sit inside the card above the grid; no radio buttons or Apply. */}
        <nav className="view-tabs" aria-label="Assignments">
          <a
            href={scopeHref('active')}
            className={scope === 'active' ? 'active' : undefined}
            aria-current={scope === 'active' ? 'page' : undefined}
          >
            ACTIVE
          </a>
          <a
            href={scopeHref('all')}
            className={scope === 'all' ? 'active' : undefined}
            aria-current={scope === 'all' ? 'page' : undefined}
          >
            ALL
          </a>
        </nav>
        {listControls('assign')}
        <table>
          <caption>{scope === 'all' ? 'All assignments' : 'Active assignments'}</caption>
          <thead>
            <tr>
              <th scope="col">Role</th>
              <th scope="col">FAIN</th>
              <th scope="col">Project Period</th>
              <th scope="col">PMS Status</th>
              <th scope="col">Assignment Start Date</th>
              <th scope="col">Assignment End Date</th>
              <th scope="col">Assignment Status</th>
              <th scope="col">Source</th>
            </tr>
          </thead>
          <tbody>
            {detail.assignments.slice(0, assignShown).map((a, i) => (
              <tr key={i}>
                {/* AB#PAM-14, G-CDP-05: the LOV label of the role (GMS Assignment, Grant PI/PD, AO, ...). */}
                <td>{dash(assignmentRoleLabel(a.role))}</td>
                {/* AB#ST-003, criterion 1: the FAIN opens Grant Detail. */}
                <td>{a.fain.trim() === '' ? EMPTY_VALUE : <FainLink fain={a.fain} />}</td>
                <td>{dash(a.projectPeriod)}</td>
                {/* AB#R-59, criterion 7: PMS Status in capitals. */}
                <td>{dash(a.pmsStatus.toUpperCase())}</td>
                {/* AB#PAM-14, G-CDP-07: Start and End dates as M/D/YYYY. */}
                <td>{formatDisplayDate(a.startDate)}</td>
                <td>{formatDisplayDate(a.endDate)}</td>
                <td>
                  <span aria-hidden="true" style={{ color: a.statusColor }}>●</span> {dash(a.status)}
                </td>
                <td>{dash(a.source)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {/* AB#ST-013, AC4: Load More adds assignment rows in steps and stops at 500 with the message. */}
        <LoadMore
          idPrefix="assign"
          shown={assignShown}
          total={assignTotal}
          hrefFor={(n) => detailHref(n, assocShown)}
        />
      </section>
      <section className="card" aria-labelledby="assoc-h">
        <h2 id="assoc-h">Grant Associations</h2>
        <nav className="view-tabs" aria-label="Grant Associations">
          <a
            href={scopeHref('active')}
            className={scope === 'active' ? 'active' : undefined}
            aria-current={scope === 'active' ? 'page' : undefined}
          >
            ACTIVE
          </a>
          <a
            href={scopeHref('all')}
            className={scope === 'all' ? 'active' : undefined}
            aria-current={scope === 'all' ? 'page' : undefined}
          >
            ALL
          </a>
        </nav>
        {listControls('assoc')}
        <table>
          <caption>Grant Associations</caption>
          <thead>
            <tr>
              <th scope="col">Role</th>
              <th scope="col">FAIN</th>
              <th scope="col">Project Period</th>
              <th scope="col">PMS Status</th>
              <th scope="col">Source</th>
            </tr>
          </thead>
          <tbody>
            {detail.grantAssociations.slice(0, assocShown).map((g, i) => (
              <tr key={i}>
                {/* AB#PAM-14, G-CDP-05: the LOV label of the role. */}
                <td>{dash(assignmentRoleLabel(g.role))}</td>
                {/* AB#ST-003, criterion 1: the FAIN opens Grant Detail. */}
                <td>{g.fain.trim() === '' ? EMPTY_VALUE : <FainLink fain={g.fain} />}</td>
                <td>{dash(g.projectPeriod)}</td>
                {/* AB#R-59, criterion 7: PMS Status in capitals. */}
                <td>{dash(g.pmsStatus.toUpperCase())}</td>
                {/* AB#R-59, criterion 3: the association's source. */}
                <td>{dash(g.source)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {/* AB#ST-013, AC4: Load More for the associations, the same rule as the assignments. */}
        <LoadMore
          idPrefix="assoc"
          shown={assocShown}
          total={assocTotal}
          hrefFor={(n) => detailHref(assignShown, n)}
        />
      </section>
      <p>
        <a href={`/contacts-by-contact?scope=${scope}`}>
          Back to Contacts
        </a>
      </p>
    </main>
  );
}
