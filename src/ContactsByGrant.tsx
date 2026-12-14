import { GRANT_ROLES } from './contactStore';
import { isAssignmentEditEnabled, isContactEditEnabled } from './featureFlags';
import { EmailLink } from './EmailLink';
import { ContactLink, grantDetailHref } from './RecordLinks';
import { formatStoredDate } from './dataFreshness';
import type { Assignment, GrantFilters, GrantRow } from './contactStore';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';

export interface ContactsByGrantProps {
  grants?: GrantRow[];
  filters?: GrantFilters;
  selected?: GrantRow;
  assignments?: Assignment[];
  // AB#ST-007, criterion 2: the selected grant record's last change time (ISO); empty when not recorded.
  selectedUpdatedAt?: string;
}

const FILTER_FIELDS: { name: keyof GrantFilters; label: string }[] = [
  { name: 'region', label: 'Region' },
  { name: 'grantProgram', label: 'Grant Program' },
  { name: 'programOffice', label: 'Program Office' },
  { name: 'gms', label: 'GMS' },
  { name: 'gmo', label: 'GMO' },
  { name: 'po', label: 'PO' },
  { name: 'pao', label: 'PAO' },
  { name: 'ao', label: 'AO' },
  { name: 'pipd', label: 'PI/PD' },
];

function queryFor(filters: GrantFilters, id?: number): string {
  const p = new URLSearchParams();
  for (const f of FILTER_FIELDS) {
    const v = filters[f.name];
    if (v) p.set(f.name, v);
  }
  if (id !== undefined) p.set('grant', String(id));
  const s = p.toString();
  return s ? `?${s}` : '';
}

// ST-002 AC1-AC4: By Grant view with an Assignments pop-out panel.
export function ContactsByGrant({
  grants = [],
  filters = {},
  selected,
  assignments = [],
  selectedUpdatedAt = '',
}: ContactsByGrantProps) {
  return (
    <main>
      <h1>Contacts - By Grant</h1>
      <form method="get" action="/grants" aria-label="Filters">
        {FILTER_FIELDS.map((f) => (
          <p key={f.name}>
            <label htmlFor={`filter-${f.name}`}>{f.label}</label>{' '}
            <input
              id={`filter-${f.name}`}
              name={f.name}
              type="text"
              maxLength={100}
              defaultValue={filters[f.name] ?? ''}
            />
          </p>
        ))}
        <button type="submit">Apply filters</button>
      </form>
      <table>
        <caption>Grants that are not closed</caption>
        <thead>
          <tr>
            <th scope="col">FAIN</th>
            {GRANT_ROLES.map((r) => (
              <th scope="col" key={r}>{r}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grants.map((g) => (
            <tr key={g.id} aria-selected={selected?.id === g.id}>
              {/* AB#ST-003, criterion 1: the FAIN opens Grant Detail. */}
              <th scope="row">
                <a href={grantDetailHref(g.id)}>{g.fain}</a>
              </th>
              {/* Every cell links to the panel so the whole row is clickable; only the
                  FAIN link is a tab stop, keeping keyboard navigation simple. */}
              {GRANT_ROLES.map((r) => (
                <td key={r}>
                  <a
                    href={`/grants${queryFor(filters, g.id)}`}
                    tabIndex={-1}
                    style={{ display: 'block', color: 'inherit', textDecoration: 'none' }}
                  >
                    {/* AB#ST-008, criterion 1: no contact in this role shows an en dash. */}
                    {g.people[r].length === 0 ? EMPTY_VALUE : g.people[r].join(', ')}
                  </a>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {selected && (
        <aside role="dialog" aria-labelledby="assignments-title" id="assignments-panel">
          <h2 id="assignments-title">Assignments - {selected.fain}</h2>
          {/* AB#ST-007, criterion 2: the Last Updated date of the grant record (yyyy-mm-dd). */}
          <p>Last Updated: {formatStoredDate(selectedUpdatedAt) || 'Not available'}</p>
          {isContactEditEnabled() && (
            <a href={`/recipient-contacts/new?grant=${selected.id}`}>Add Recipient Contact</a>
          )}{' '}
          {isAssignmentEditEnabled() && selected.gsModule === 'MGM' && (
            <>
              <a href={`/grants/${selected.id}/edit-assignment`}>Edit Grantor Assignment</a>{' '}
            </>
          )}
          <a href={`/send-email?grant=${selected.id}`}>Send Email</a>{' '}
          <a
            href={`/grants/${selected.id}/export`}
            aria-label="Export assignments"
            title="Export"
          >
            <span aria-hidden="true">&#x2B07;</span> Export
          </a>
          <table>
            <thead>
              <tr>
                <th scope="col">Role</th>
                <th scope="col">Name</th>
                <th scope="col">Phone</th>
                <th scope="col">Email</th>
                <th scope="col">Start Date</th>
                <th scope="col">End Date</th>
              </tr>
            </thead>
            <tbody>
              {assignments.map((a, i) => (
                <tr key={i}>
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
          <a href={`/grants${queryFor(filters)}`}>Close</a>
        </aside>
      )}
    </main>
  );
}
