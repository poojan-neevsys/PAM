import type { ReactNode } from 'react';
import { GRANT_ROLES, RECIPIENT_CONTACT_ROLES, parseRoles } from '../contactStore';
import type { Assignment, GrantRow, GrantStoredFinancials } from '../contactStore';
import { grantRoleCode } from '../stores/assignmentModel';
import { EmailLink } from '../EmailLink';
import { ContactLink } from '../RecordLinks';
import { formatStoredDate } from '../dataFreshness';
import { EMPTY_VALUE, orEmptyDash } from '../emptyValue';
import { programOfficeLabel } from '../gridControls';
import { NoItemsMessage } from '../Pager';
import type { GrantSummaryData } from '../GrantDetailRightRail';
import type { GrantContactsView } from './types';

// AB#R-57, Contacts tab: the full-width cards and lists of Grant Detail (no Grant Summary or right-hand cards on this tab).
const CARD_STYLE = { background: '#fff', padding: '0.75rem 1rem', marginBottom: '1rem' } as const;
// AB#R-57, criterion 2: one person card of Primary Assignments (white top, grey bottom); the cards wrap on narrow screens.
const PERSON_CARD_STYLE = { border: '1px solid #c4c4c4', borderRadius: 4, flex: '1 1 220px', minWidth: 200, maxWidth: 320, overflow: 'hidden' } as const;
const PERSON_TOP_STYLE = { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', padding: '0.5rem 0.75rem', background: '#fff' } as const;
const PERSON_BOTTOM_STYLE = { display: 'grid', gap: '0.25rem', padding: '0.5rem 0.75rem', background: '#f2f2f2' } as const;
const ROW_STYLE = { display: 'flex', alignItems: 'center', gap: '0.4rem' } as const;
const TOOLBAR_STYLE = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' } as const;
const SEARCH_FORM_STYLE = { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' } as const;
const ICON_LINK_STYLE = { display: 'inline-flex', alignItems: 'center', color: 'inherit' } as const;

// AB#R-57, criterion 3: the query parameter of each list's search (Upcoming and Expired, Grant Associations).
const SEARCH_FIELD = { upcoming: 'cu', associations: 'ca' } as const;
type SearchList = keyof typeof SEARCH_FIELD;

// AB#R-57: the inline icons (drawn with the current text colour, hidden from screen readers).
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flex: '0 0 auto' }}>
      {children}
    </svg>
  );
}

// AB#R-57, criterion 2: one card per person of a primary role; a role with nobody shows dashes.
function PrimaryCard({ role, person }: { role: string; person?: Assignment }) {
  const start = person ? formatStoredDate(person.startDate) : '';
  const end = person ? formatStoredDate(person.endDate) : '';
  const name = person?.name.trim() ?? '';
  const email = person?.email.trim() ?? '';
  return (
    <li className="contact-card" style={PERSON_CARD_STYLE}>
      <div style={PERSON_TOP_STYLE}>
        <div>
          <strong>{role}</strong>
          <div>{person && name !== '' ? <ContactLink name={person.name} email={person.email} role={person.role} /> : EMPTY_VALUE}</div>
        </div>
        <Icon>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
        </Icon>
      </div>
      <div style={PERSON_BOTTOM_STYLE}>
        <div style={ROW_STYLE}>
          <Icon>
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="M3 7l9 6 9-6" />
          </Icon>
          <span>{email !== '' ? <EmailLink address={person?.email ?? ''} /> : EMPTY_VALUE}</span>
        </div>
        <div style={ROW_STYLE}>
          <Icon>
            <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />
          </Icon>
          <span>{orEmptyDash(person?.phone ?? '')}</span>
        </div>
        <div style={ROW_STYLE}>
          <Icon>
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M3 10h18M8 3v4M16 3v4" />
          </Icon>
          <span>
            {(start || EMPTY_VALUE)} - {person ? (end || <em>empty</em>) : EMPTY_VALUE}
          </span>
        </div>
      </div>
    </li>
  );
}

// AB#R-57, criterion 1: a section card whose arrow (on the title line, before the title) collapses it.
function CollapsibleCard({ id, title, open = true, children }: { id: string; title: string; open?: boolean; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`} id={id} className="card" style={CARD_STYLE}>
      <details open={open}>
        <summary style={{ cursor: 'pointer' }}>
          <h2 id={`${id}-title`} style={{ display: 'inline', fontSize: '1.1rem', margin: 0 }}>{title}</h2>
        </summary>
        <div style={{ marginTop: '0.75rem' }}>{children}</div>
      </details>
    </section>
  );
}

// AB#R-57, criterion 3: the search box, saved filter and refresh icons of one list. Only this list's own search is changed.
function ListToolbar({ pagePath, which, search, label }: { pagePath: string; which: SearchList; search: GrantContactsView['search']; label: string }) {
  const field = SEARCH_FIELD[which];
  const otherList: SearchList = which === 'upcoming' ? 'associations' : 'upcoming';
  const otherField = SEARCH_FIELD[otherList];
  const inputId = `${field}-search`;
  const refreshQuery = new URLSearchParams({ tab: 'contacts' });
  if (search.upcoming !== '') refreshQuery.set(SEARCH_FIELD.upcoming, search.upcoming);
  if (search.associations !== '') refreshQuery.set(SEARCH_FIELD.associations, search.associations);
  return (
    <div style={TOOLBAR_STYLE}>
      <form method="get" action={pagePath} role="search" style={SEARCH_FORM_STYLE}>
        <input type="hidden" name="tab" value="contacts" />
        <input type="hidden" name={otherField} value={search[otherList]} />
        <label htmlFor={inputId}>{`Search ${label}`}</label>
        <input id={inputId} type="search" name={field} defaultValue={search[which]} />
        <button type="submit">Search</button>
      </form>
      <div style={{ display: 'flex', gap: '0.75rem' }}>
        <a href={`${pagePath}?${refreshQuery.toString()}`} aria-label={`Refresh ${label}`} title="Refresh" style={ICON_LINK_STYLE}>
          <Icon>
            <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
          </Icon>
        </a>
        <a href="/saved-filters" aria-label={`Saved filters for ${label}`} title="Saved filters" style={ICON_LINK_STYLE}>
          <Icon>
            <path d="M3 5h18l-7 8v6l-4 2v-8z" />
          </Icon>
        </a>
      </div>
    </div>
  );
}

// AB#R-57, criterion 2 / Assumption: the primary cards follow the role order (GMS, GMO, PO, PAO, AO, PI/PD); one card per person,
// and one dash card for a role with nobody. Names are sorted A to Z within a role.
function primaryCardsOf(primary: Assignment[]): { role: string; person?: Assignment }[] {
  return GRANT_ROLES.flatMap((code) => {
    const people = primary
      .filter((a) => grantRoleCode(a.role.trim()) === code)
      .sort((a, b) => a.name.localeCompare(b.name));
    return people.length === 0 ? [{ role: code }] : people.map((person) => ({ role: code, person }));
  });
}

// AB#R-57, criterion 4: the Contacts tab of Grant Detail, drawn at full width: the Primary Assignments cards, the Upcoming and Expired
// Assignments list, the Grant Associations list, and then All Contacts (collapsed). Lists sort by Name, A to Z.
// AB#PAM-14, U-15.5: the list columns follow the stored Source, Status and dates.
export function GrantContactsSection({ assignments, view, pagePath }: { assignments: Assignment[]; view?: GrantContactsView; pagePath: string }) {
  const search = view?.search ?? { upcoming: '', associations: '' };
  const primaryCards = primaryCardsOf(view?.primary ?? []);
  const upcomingExpired = view?.upcomingExpired ?? [];
  const associations = view?.associations ?? [];
  const rows = [...assignments].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      {/* AB#R-57, criterion 2: Primary Assignments (6): the number is how many cards are shown. */}
      <CollapsibleCard id="grant-primary-contacts" title={`Primary Assignments (${primaryCards.length})`}>
        <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexWrap: 'wrap', gap: '0.75rem', margin: 0 }}>
          {primaryCards.map((c, i) => (
            <PrimaryCard key={`${i}-${c.role}`} role={c.role} person={c.person} />
          ))}
        </ul>
      </CollapsibleCard>
      {/* AB#R-57, criterion 3: Upcoming and Expired Assignments, its own search. */}
      <CollapsibleCard id="grant-upcoming" title="Upcoming and Expired Assignments">
        <ListToolbar pagePath={pagePath} which="upcoming" search={search} label="Upcoming and Expired Assignments" />
        {upcomingExpired.length === 0 ? (
          <NoItemsMessage />
        ) : (
          <table>
            <caption>Upcoming and expired assignments of the grant</caption>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Phone</th>
                <th scope="col">Email</th>
                <th scope="col">Role</th>
                <th scope="col">Assignment Start Date</th>
                <th scope="col">Assignment End Date</th>
                <th scope="col">Assignment Status</th>
                <th scope="col">Source</th>
              </tr>
            </thead>
            <tbody>
              {upcomingExpired.map((a, i) => (
                <tr key={`${i}-${a.role}-${a.name}-${a.email}`}>
                  <td>{a.name.trim() === '' ? EMPTY_VALUE : <ContactLink name={a.name} email={a.email} role={a.role} />}</td>
                  <td>{orEmptyDash(a.phone)}</td>
                  <td>{a.email.trim() === '' ? EMPTY_VALUE : <EmailLink address={a.email} />}</td>
                  <td>{orEmptyDash(a.role)}</td>
                  <td>{formatStoredDate(a.startDate) || EMPTY_VALUE}</td>
                  <td>{formatStoredDate(a.endDate) || EMPTY_VALUE}</td>
                  <td>{a.status}</td>
                  <td>{orEmptyDash(a.source)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CollapsibleCard>
      {/* AB#R-57, criteria 3-4: Grant Associations (people without dates included), its own search. */}
      <CollapsibleCard id="grant-associations" title="Grant Associations">
        <ListToolbar pagePath={pagePath} which="associations" search={search} label="Grant Associations" />
        {associations.length === 0 ? (
          <NoItemsMessage />
        ) : (
          <table>
            <caption>Other contacts linked to the grant</caption>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Phone</th>
                <th scope="col">Email</th>
                <th scope="col">Role</th>
                <th scope="col">Source</th>
              </tr>
            </thead>
            <tbody>
              {associations.map((a, i) => (
                <tr key={`${i}-${a.role}-${a.name}-${a.email}`}>
                  <td>{a.name.trim() === '' ? EMPTY_VALUE : <ContactLink name={a.name} email={a.email} role={a.role} />}</td>
                  <td>{orEmptyDash(a.phone)}</td>
                  <td>{a.email.trim() === '' ? EMPTY_VALUE : <EmailLink address={a.email} />}</td>
                  <td>{orEmptyDash(a.role)}</td>
                  <td>{orEmptyDash(a.source)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CollapsibleCard>
      {/* AB#R-57, criterion 1: All Contacts is last and starts collapsed. */}
      <CollapsibleCard id="grant-contacts" title="All Contacts" open={false}>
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
      </CollapsibleCard>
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
    programOffice: programOfficeLabel(g.programOffice ?? ''),
    portfolio: extra.portfolio ?? '',
    region: g.region ?? '',
    usaspendingUrl: extra.usaspendingUrl ?? '',
  };
}
