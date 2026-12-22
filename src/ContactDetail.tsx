import type { ContactDetail as Detail } from './contactStore';
import { isContactEditEnabled } from './featureFlags';
import { EmailLink } from './EmailLink';
import { FainLink, RecipientLinks } from './RecordLinks';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { LOAD_MORE_STEP, LoadMore } from './Pager';
import { assignmentRoleLabel } from './contactsByGrant/filters';
import { formatDisplayDate, formatDisplayDateTime } from './displayFormat';
import { displayContactName } from './stores/contactModel';

export interface ContactDetailProps {
  detail: Detail;
  scope?: 'active' | 'all';
  grantor?: boolean;
  // AB#ST-013, AC4: the rows requested so far by each Load More list (the first step when not given).
  assignmentLimit?: number;
  associationLimit?: number;
  // AB#ST-014, criterion 2: when the server passes only the rows of the requested steps, these are the full counts.
  assignmentTotal?: number;
  associationTotal?: number;
}

// ST-005 AC1-AC3: recipient Contact Detail. ST-006 AC1: grantor variant.
export function ContactDetail({
  detail, scope = 'active', grantor = false, assignmentLimit = LOAD_MORE_STEP, associationLimit = LOAD_MORE_STEP,
  assignmentTotal, associationTotal,
}: ContactDetailProps) {
  // AB#ST-008, criterion 1: empty values on the detail card show an en dash.
  const dash = (v: string) => orEmptyDash(v);
  const query = `name=${encodeURIComponent(detail.name)}&email=${encodeURIComponent(detail.email)}`;
  const assignTotal = assignmentTotal ?? detail.assignments.length;
  const assocTotal = associationTotal ?? detail.grantAssociations.length;
  // AB#ST-013, AC4: each list shows its requested rows (stopping at the total); Load More asks for the next step.
  const assignShown = Math.min(assignmentLimit, assignTotal);
  const assocShown = Math.min(associationLimit, assocTotal);
  const detailHref = (assign: number, assoc: number) => {
    const p = new URLSearchParams({ name: detail.name, email: detail.email, scope });
    if (grantor) p.set('type', 'grantor');
    p.set('assignLimit', String(assign));
    p.set('assocLimit', String(assoc));
    return `/contact-detail?${p.toString()}`;
  };
  // AB#PAM-14, G-CDP-08: the ACTIVE / ALL tabs are links to the same Contact Detail with the other scope.
  const scopeHref = (s: 'active' | 'all') => {
    const p = new URLSearchParams({ name: detail.name, email: detail.email, scope: s });
    if (grantor) p.set('type', 'grantor');
    return `/contact-detail?${p.toString()}`;
  };
  return (
    <main>
      {/* AB#ST-008, criterion 1: an empty name in the detail heading shows an en dash. */}
      {/* AB#PAM-16, criterion 1: a system-id name shows the email in the title (or a dash). */}
      <h1>Contact Detail - {dash(displayContactName(detail.name, detail.email))}</h1>
      {/* AB#PAM-14, G-CDP-09 (AC9): each card is a white .card section on the grey page. */}
      <section className="card" aria-labelledby="summary-h">
        <h2 id="summary-h">Contact Summary</h2>
        <dl>
          {/* AB#PAM-14, G-CDP-01: the stored job title of the contact. */}
          <dt>Job Title</dt>
          <dd>{dash(detail.jobTitle)}</dd>
          <dt>Recipient(s)</dt>
          {/* AB#ST-003, criterion 6: each recipient name opens Recipient Detail. */}
          <dd>{detail.recipients.length === 0 ? EMPTY_VALUE : <RecipientLinks names={detail.recipients} />}</dd>
          {/* AB#PAM-14, G-CDP-02: the stored department of the contact. */}
          <dt>Department</dt>
          <dd>{dash(detail.departments.join(', '))}</dd>
          <dt>Source</dt>
          <dd>{dash(detail.sources.join(', '))}</dd>
          <dt>Email</dt>
          <dd>{detail.email.trim() === '' ? EMPTY_VALUE : <EmailLink address={detail.email} />}</dd>
          <dt>Phone</dt>
          <dd>{dash(detail.phone)}</dd>
          {/* AB#PAM-14, G-CDP-07: Last Updated as a date-time, M/D/YYYY h:mm AM/PM. */}
          <dt>Last Updated</dt>
          <dd>{formatDisplayDateTime(detail.lastUpdated)}</dd>
        </dl>
        {/* ST-006 AC1: grantor detail has no Edit button and no Comment card. */}
        {/* AB#PAM-14, G-CDP-04 (AC4): Edit is shown only while pam.feature.contactEdit is on (FR-CON-00, PERM-15). */}
        {!grantor && isContactEditEnabled() && (
          <form method="get" action="/recipient-contacts/edit">
            <input type="hidden" name="name" value={detail.name} />
            <input type="hidden" name="email" value={detail.email} />
            <button type="submit">Edit</button>
          </form>
        )}
      </section>
      {!grantor && (
        <section className="card" aria-labelledby="comment-h">
          <h2 id="comment-h">Comment</h2>
          {/* AB#PAM-14, G-CDP-03: the stored comment of the contact. */}
          <p>{dash(detail.comment)}</p>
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
        <table>
          <caption>{scope === 'all' ? 'All assignments' : 'Active assignments'}</caption>
          <thead>
            <tr>
              <th scope="col">Role</th>
              <th scope="col">FAIN</th>
              <th scope="col">Project Period</th>
              <th scope="col">PMS Status</th>
              <th scope="col">Start Date</th>
              <th scope="col">End Date</th>
              <th scope="col">Status</th>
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
                <td>{dash(a.pmsStatus)}</td>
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
        <table>
          <caption>Grant Associations</caption>
          <thead>
            <tr>
              <th scope="col">FAIN</th>
              <th scope="col">Role</th>
              <th scope="col">Project Period</th>
              <th scope="col">PMS Status</th>
            </tr>
          </thead>
          <tbody>
            {detail.grantAssociations.slice(0, assocShown).map((g, i) => (
              <tr key={i}>
                {/* AB#ST-008, criterion 1: empty association fields show an en dash. */}
                <td>{g.fain.trim() === '' ? EMPTY_VALUE : <FainLink fain={g.fain} />}</td>
                {/* AB#PAM-14, G-CDP-05: the LOV label of the role. */}
                <td>{dash(assignmentRoleLabel(g.role))}</td>
                <td>{dash(g.projectPeriod)}</td>
                <td>{dash(g.pmsStatus)}</td>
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
        <a href={`/contacts-by-contact?scope=${scope}`} data-from={query ? 'contact-detail' : undefined}>
          Back to Contacts
        </a>
      </p>
    </main>
  );
}
