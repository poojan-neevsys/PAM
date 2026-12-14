import type { ContactDetail as Detail } from './contactStore';
import { isContactEditEnabled } from './featureFlags';
import { EmailLink } from './EmailLink';
import { FainLink, RecipientLinks } from './RecordLinks';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';

export interface ContactDetailProps {
  detail: Detail;
  scope?: 'active' | 'all';
  grantor?: boolean;
}

// ST-005 AC1-AC3: recipient Contact Detail. ST-006 AC1: grantor variant.
export function ContactDetail({ detail, scope = 'active', grantor = false }: ContactDetailProps) {
  // AB#ST-008, criterion 1: empty values on the detail card show an en dash.
  const dash = (v: string) => orEmptyDash(v);
  const query = `name=${encodeURIComponent(detail.name)}&email=${encodeURIComponent(detail.email)}`;
  return (
    <main>
      {/* AB#ST-008, criterion 1: an empty name in the detail heading shows an en dash. */}
      <h1>Contact Detail - {dash(detail.name)}</h1>
      <section aria-labelledby="summary-h">
        <h2 id="summary-h">Contact Summary</h2>
        <dl>
          <dt>Job Title</dt>
          <dd>{dash(detail.jobTitle)}</dd>
          <dt>Recipient(s)</dt>
          {/* AB#ST-003, criterion 6: each recipient name opens Recipient Detail. */}
          <dd>{detail.recipients.length === 0 ? EMPTY_VALUE : <RecipientLinks names={detail.recipients} />}</dd>
          <dt>Department</dt>
          <dd>{dash(detail.departments.join(', '))}</dd>
          <dt>Source</dt>
          <dd>{dash(detail.sources.join(', '))}</dd>
          <dt>Email</dt>
          <dd>{detail.email.trim() === '' ? EMPTY_VALUE : <EmailLink address={detail.email} />}</dd>
          <dt>Phone</dt>
          <dd>{dash(detail.phone)}</dd>
          <dt>Last Updated</dt>
          <dd>{dash(detail.lastUpdated)}</dd>
        </dl>
        {/* ST-006 AC1: grantor detail has no Edit button and no Comment card. */}
        {!grantor && (
          <p>
            {/* ST-005 AC3: Edit is always present; D-011 keeps it inert where contact edits are off. */}
            {/* ST-008: Edit opens Edit Recipient Contact when the contact edit switch is on. */}
            {isContactEditEnabled() ? (
              <form method="get" action="/recipient-contacts/edit">
                <input type="hidden" name="name" value={detail.name} />
                <input type="hidden" name="email" value={detail.email} />
                <button type="submit">Edit</button>
              </form>
            ) : (
              <>
                <button type="button" disabled aria-describedby="edit-off">Edit</button>{' '}
                <span id="edit-off">Contact editing is currently turned off.</span>
              </>
            )}
          </p>
        )}
      </section>
      {!grantor && (
        <section aria-labelledby="comment-h">
          <h2 id="comment-h">Comment</h2>
          <p>No comments.</p>
        </section>
      )}
      <section aria-labelledby="assign-h">
        <h2 id="assign-h">Primary Assignments</h2>
        <form method="get" action="/contact-detail" aria-label="Assignment scope">
          <input type="hidden" name="name" value={detail.name} />
          <input type="hidden" name="email" value={detail.email} />
          {grantor && <input type="hidden" name="type" value="grantor" />}
          <fieldset>
            <legend>Show</legend>
            <label>
              <input type="radio" name="scope" value="active" defaultChecked={scope === 'active'} /> Active
            </label>{' '}
            <label>
              <input type="radio" name="scope" value="all" defaultChecked={scope === 'all'} /> All
            </label>
          </fieldset>
          <button type="submit">Apply</button>
        </form>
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
            {detail.assignments.map((a, i) => (
              <tr key={i}>
                <td>{dash(a.role)}</td>
                {/* AB#ST-003, criterion 1: the FAIN opens Grant Detail. */}
                <td>{a.fain.trim() === '' ? EMPTY_VALUE : <FainLink fain={a.fain} />}</td>
                <td>{dash(a.projectPeriod)}</td>
                <td>{dash(a.pmsStatus)}</td>
                <td>{dash(a.startDate)}</td>
                <td>{dash(a.endDate)}</td>
                <td>
                  <span aria-hidden="true" style={{ color: a.statusColor }}>●</span> {dash(a.status)}
                </td>
                <td>{dash(a.source)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section aria-labelledby="assoc-h">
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
            {detail.grantAssociations.map((g, i) => (
              <tr key={i}>
                {/* AB#ST-008, criterion 1: empty association fields show an en dash. */}
                <td>{g.fain.trim() === '' ? EMPTY_VALUE : <FainLink fain={g.fain} />}</td>
                <td>{dash(g.role)}</td>
                <td>{dash(g.projectPeriod)}</td>
                <td>{dash(g.pmsStatus)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p>
        <a href={`/contacts-by-contact?scope=${scope}`} data-from={query ? 'contact-detail' : undefined}>
          Back to Contacts
        </a>
      </p>
    </main>
  );
}
