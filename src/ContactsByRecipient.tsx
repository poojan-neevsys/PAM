import { GRANT_ROLES } from './contactStore';
import { isContactEditEnabled } from './featureFlags';
import type { Assignment, RecipientFilters, RecipientRow } from './contactStore';

export interface ContactsByRecipientProps {
  recipients?: RecipientRow[];
  filters?: RecipientFilters;
  expanded?: string[];
  selected?: string;
  assignmentsByFain?: { fain: string; assignments: Assignment[] }[];
}

const FILTER_FIELDS: { name: keyof RecipientFilters; label: string }[] = [
  { name: 'recipient', label: 'Recipient' },
  { name: 'region', label: 'Region' },
  { name: 'grantProgram', label: 'Grant Program' },
  { name: 'programOffice', label: 'Program Office' },
];

function queryFor(filters: RecipientFilters, expanded: string[], selected?: string): string {
  const p = new URLSearchParams();
  for (const f of FILTER_FIELDS) {
    const v = filters[f.name];
    if (v) p.set(f.name, v);
  }
  for (const e of expanded) p.append('expand', e);
  if (selected !== undefined) p.set('recipient_open', selected);
  const s = p.toString();
  return s ? `?${s}` : '';
}

// ST-003 AC3: comma-separated alphabetical names; extra names behind "show more".
function Names({ names }: { names: string[] }) {
  if (names.length <= 1) return <>{names.join('')}</>;
  return (
    <>
      {names[0]},{' '}
      <details>
        <summary>show more</summary>
        {names.slice(1).join(', ')}
      </details>
    </>
  );
}

// ST-003 AC1-AC5: By Recipient view with expandable grant lines and Assignments panel.
export function ContactsByRecipient({
  recipients = [],
  filters = {},
  expanded = [],
  selected,
  assignmentsByFain = [],
}: ContactsByRecipientProps) {
  return (
    <main className="recipients-page">
      <h1>Contacts</h1>
      <nav className="view-tabs" aria-label="Contacts views">
        <a href="/grants">By Grant</a>
        <a href="/recipients" className="active" aria-current="page">By Recipient</a>
        <a href="/contacts-by-contact">By Contact</a>
      </nav>
      <h2 className="list-title">Contacts List by Recipients</h2>
      <form method="get" action="/recipients" aria-label="Filters">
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
        <caption>Recipients with grants that are not closed</caption>
        <thead>
          <tr>
            <th scope="col">Recipient</th>
            <th scope="col">Active Grants</th>
            {GRANT_ROLES.map((r) => (
              <th scope="col" key={r}>{r}</th>
            ))}
          </tr>
        </thead>
        {recipients.map((r) => {
          const isOpen = expanded.includes(r.name);
          const nextExpanded = isOpen ? expanded.filter((e) => e !== r.name) : [...expanded, r.name];
          return (
            <tbody key={r.name}>
              <tr aria-selected={selected === r.name}>
                <th scope="row">
                  <a
                    href={`/recipients${queryFor(filters, nextExpanded, selected)}`}
                    aria-expanded={isOpen}
                    aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${r.name}`}
                  >
                    {isOpen ? '[-]' : '[+]'}
                  </a>{' '}
                  <a href={`/recipients${queryFor(filters, expanded, r.name)}`}>{r.name}</a>
                </th>
                <td>{r.activeGrants}</td>
                {GRANT_ROLES.map((role) => (
                  <td key={role}>
                    <Names names={r.people[role]} />
                  </td>
                ))}
              </tr>
              {isOpen &&
                r.grants.map((g) => (
                  <tr key={g.id}>
                    <th scope="row">{g.fain}</th>
                    <td></td>
                    {GRANT_ROLES.map((role) => (
                      <td key={role}>{g.people[role].join(', ')}</td>
                    ))}
                  </tr>
                ))}
            </tbody>
          );
        })}
      </table>
      {selected !== undefined && (
        <aside role="dialog" aria-labelledby="assignments-title" id="assignments-panel">
          <h2 id="assignments-title">Assignments - {selected}</h2>
          {isContactEditEnabled() && (
            <a href={`/recipient-contacts/new?recipient=${encodeURIComponent(selected)}`}>Add Recipient Contact</a>
          )}{' '}
          <a href={`/send-email?recipient=${encodeURIComponent(selected)}`}>Send Email</a>
          {assignmentsByFain.map((grp) => (
            <section key={grp.fain} aria-label={`FAIN ${grp.fain}`}>
              <h3>{grp.fain}</h3>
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
                  {grp.assignments.map((a, i) => (
                    <tr key={i}>
                      <td>{a.role}</td>
                      <td>{a.name}</td>
                      <td>{a.phone}</td>
                      <td>{a.email}</td>
                      <td>{a.startDate}</td>
                      <td>{a.endDate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
          <a href={`/recipients${queryFor(filters, expanded)}`}>Close</a>
        </aside>
      )}
    </main>
  );
}
