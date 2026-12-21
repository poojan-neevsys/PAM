import { RECIPIENT_CONTACT_ROLES, parseRoles, sortAssignments } from '../contactStore';
import type { Assignment, GrantRow, GrantStoredFinancials } from '../contactStore';
import { EmailLink } from '../EmailLink';
import { ContactLink, grantDetailHref } from '../RecordLinks';
import { formatStoredDate } from '../dataFreshness';
import { EMPTY_VALUE, orEmptyDash } from '../emptyValue';
import { NoItemsMessage, Pager } from '../Pager';
import type { GrantSummaryData } from '../GrantDetailRightRail';
import { GrantContactsView } from './types';

// AB#PAM-10, criterion 4 (FR-GDP-10): a card of the Contacts tab (primary assignment cards and the grant associations' frame).
const CONTACT_CARD_STYLE = { border: '1px solid #c4c4c4', borderRadius: 4, padding: '0.5rem 0.75rem', minWidth: 200 } as const;

// AB#FIX-05, criterion 1 (FR-GDP-02): the Contacts tab of Grant Detail. AB#PAM-10, criterion 4 (FR-GDP-10): it shows the primary
// assignment cards, the upcoming and expired assignments grid (Status and Source), the grant associations, and then every grantor and
// recipient contact of the grant. Recipient contacts hold the recipient-side roles (RECIPIENT_CONTACT_ROLES); every other role is grantor staff.
export function GrantContactsSection({ assignments, view }: { assignments: Assignment[]; view?: GrantContactsView }) {
  const rows = sortAssignments(assignments);
  const primary = view?.primary ?? [];
  const upcomingExpired = view?.upcomingExpired ?? [];
  const associations = view?.associations ?? [];
  return (
    <>
      <section aria-labelledby="grant-primary-contacts-title" id="grant-primary-contacts">
        <h2 id="grant-primary-contacts-title">Primary Assignments</h2>
        {primary.length === 0 ? (
          <NoItemsMessage />
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {primary.map((a, i) => (
              <li key={`${i}-${a.role}-${a.name}-${a.email}`} className="contact-card" style={CONTACT_CARD_STYLE}>
                <strong>{orEmptyDash(a.role)}</strong>
                <div>{a.name.trim() === '' ? EMPTY_VALUE : <ContactLink name={a.name} email={a.email} role={a.role} />}</div>
                <div>{a.email.trim() === '' ? EMPTY_VALUE : <EmailLink address={a.email} />}</div>
                <div>{orEmptyDash(a.phone)}</div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {/* AB#PAM-10, criterion 4 (FR-GDP-10): the upcoming and expired assignments, with Status and Source. */}
      <section aria-labelledby="grant-upcoming-title" id="grant-upcoming">
        <h2 id="grant-upcoming-title">Upcoming and Expired Assignments</h2>
        {upcomingExpired.length === 0 ? (
          <NoItemsMessage />
        ) : (
          <table>
            <caption>Upcoming and expired assignments of the grant</caption>
            <thead>
              <tr>
                <th scope="col">Status</th>
                <th scope="col">Role</th>
                <th scope="col">Name</th>
                <th scope="col">Phone</th>
                <th scope="col">Email</th>
                <th scope="col">Start Date</th>
                <th scope="col">End Date</th>
                <th scope="col">Source</th>
              </tr>
            </thead>
            <tbody>
              {upcomingExpired.map((a, i) => (
                <tr key={`${i}-${a.role}-${a.name}-${a.email}`}>
                  <td>{a.status}</td>
                  <td>{orEmptyDash(a.role)}</td>
                  <td>{a.name.trim() === '' ? EMPTY_VALUE : <ContactLink name={a.name} email={a.email} role={a.role} />}</td>
                  <td>{orEmptyDash(a.phone)}</td>
                  <td>{a.email.trim() === '' ? EMPTY_VALUE : <EmailLink address={a.email} />}</td>
                  <td>{formatStoredDate(a.startDate) || EMPTY_VALUE}</td>
                  <td>{formatStoredDate(a.endDate) || EMPTY_VALUE}</td>
                  <td>{orEmptyDash(a.source)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {/* AB#PAM-10, criterion 4 (FR-GDP-10): the grant associations, the other grants of the grant's recipient. */}
      <section aria-labelledby="grant-associations-title" id="grant-associations">
        <h2 id="grant-associations-title">Grant Associations</h2>
        {associations.length === 0 ? (
          <NoItemsMessage />
        ) : (
          <table>
            <caption>Other grants of the same recipient</caption>
            <thead>
              <tr>
                <th scope="col">FAIN</th>
                <th scope="col">Program Office</th>
                <th scope="col">Status</th>
                <th scope="col">Project Period End</th>
              </tr>
            </thead>
            <tbody>
              {associations.map((g) => (
                <tr key={g.id}>
                  <th scope="row"><a href={grantDetailHref(g.id)}>{g.fain}</a></th>
                  <td>{orEmptyDash(g.programOffice)}</td>
                  <td>{orEmptyDash(g.status)}</td>
                  <td>{formatStoredDate(g.projectPeriodEnd ?? '') || EMPTY_VALUE}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {/* AB#PAM-10, round 2 (FR-GDP-10): the associations grid pages in SQL; the pager shows the total of all associations. */}
        {view !== undefined && view.associationsPaging !== undefined && (
          <Pager idPrefix="grant-assoc" label="Grant associations pages" total={view.associationsTotal} {...view.associationsPaging} />
        )}
      </section>
      <section aria-labelledby="grant-contacts-title" id="grant-contacts">
        <h2 id="grant-contacts-title">All Contacts</h2>
        {rows.length === 0 ? (
          <NoItemsMessage />
        ) : (
          <table>
          <caption>Grantor and recipient contacts of the grant</caption>
          <thead>
            <tr>
              <th scope="col">Contact Type</th>
              <th scope="col">Role</th>
              <th scope="col">Name</th>
              <th scope="col">Phone</th>
              <th scope="col">Email</th>
              <th scope="col">Start Date</th>
              <th scope="col">End Date</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a, i) => (
              <tr key={i}>
                <td>{parseRoles(a.role).some((r) => (RECIPIENT_CONTACT_ROLES as readonly string[]).includes(r)) ? 'Recipient' : 'Grantor'}</td>
                <td>{orEmptyDash(a.role)}</td>
                <td>{a.name.trim() === '' ? EMPTY_VALUE : <ContactLink name={a.name} email={a.email} role={a.role} />}</td>
                <td>{orEmptyDash(a.phone)}</td>
                <td>{a.email.trim() === '' ? EMPTY_VALUE : <EmailLink address={a.email} />}</td>
                <td>{orEmptyDash(a.startDate)}</td>
                <td>{orEmptyDash(a.endDate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      </section>
    </>
  );
}

// AB#FIX-05, criterion 2 (FR-GDP-03): the Grant Summary card data of the selected grant (empty values show an en dash).
// AB#PAM-11, criterion 4: the stored project and current budget periods of the grant record are read when recorded; the
// budget row values are kept when the grant record holds none.
// AB#PAM-14, U-15.2 G-GDP-07 / G-GDP-08 (AC2-AC4, AC6): the card's GS Module, Grant Program, ACF Program Office, ACF Region, OGM
// Portfolio (the Portfolio is read by the caller) and USA Spending Link (empty when not recorded).
export function grantSummaryOf(
  g: GrantRow,
  stored?: GrantStoredFinancials,
  extra: { portfolio?: string; usaspendingUrl?: string } = {}
): GrantSummaryData {
  return {
    fain: g.fain,
    fundingOpportunityNumber: g.fundingOpportunityNumber ?? '',
    projectPeriodStart: stored?.projectPeriodStart || (g.projectPeriodStart ?? ''),
    projectPeriodEnd: stored?.projectPeriodEnd || (g.projectPeriodEnd ?? ''),
    currentDocumentNumber: g.currentDocumentNumber ?? '',
    currentBudgetStart: stored?.currentBudgetStart || (g.currentBudgetStart ?? ''),
    currentBudgetEnd: stored?.currentBudgetEnd || (g.currentBudgetEnd ?? ''),
    gsModule: g.gsModule ?? '',
    grantProgram: g.grantProgram ?? '',
    programOffice: g.programOffice ?? '',
    portfolio: extra.portfolio ?? '',
    region: g.region ?? '',
    usaspendingUrl: extra.usaspendingUrl ?? '',
  };
}
