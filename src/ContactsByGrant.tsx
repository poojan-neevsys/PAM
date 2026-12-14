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

// Query string of a grants page: the filter values, the grant selected (when given) and any base parameters first.
export function queryFor(filters: GrantFilters, id?: number, base: Record<string, string> = {}): string {
  const p = new URLSearchParams(base);
  for (const f of FILTER_FIELDS) {
    const v = filters[f.name];
    if (v) p.set(f.name, v);
  }
  if (id !== undefined) p.set('grant', String(id));
  const s = p.toString();
  return s ? `?${s}` : '';
}

export interface GrantsGridProps {
  caption: string;
  grants: GrantRow[];
  // The grant currently selected in the grid (its row is marked aria-selected).
  selectedId?: number;
  // Where the cells of a row link (the whole row is clickable; only the FAIN link is a tab stop).
  rowHref: (id: number) => string;
}

// The Grants grid: FAIN (opens Grant Detail) and one column per GRANT_ROLES role. Shared by By Grant and the
// Grant Program / Program Office / Portfolio record pages (AB#ST-010, criterion 2), so both show the same columns.
export function GrantsGrid({ caption, grants, selectedId, rowHref }: GrantsGridProps) {
  return (
    <table>
      <caption>{caption}</caption>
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
          <tr key={g.id} aria-selected={selectedId === g.id}>
            {/* AB#ST-003, criterion 1: the FAIN opens Grant Detail. */}
            <th scope="row">
              <a href={grantDetailHref(g.id)}>{g.fain}</a>
            </th>
            {/* Every cell links to the panel so the whole row is clickable; only the FAIN link is a tab stop,
                keeping keyboard navigation simple. */}
            {GRANT_ROLES.map((r) => (
              <td key={r}>
                <a
                  href={rowHref(g.id)}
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
  );
}

// The Filters form of the Grants view. Shared with the record pages (AB#ST-010, criterion 2, FR-GRID), so the same
// filters apply there. hiddenFields keep the page's own context (e.g. the record's value) when the form is submitted.
export function GrantFilterForm({
  filters,
  action,
  hiddenFields = {},
}: {
  filters: GrantFilters;
  action: string;
  hiddenFields?: Record<string, string>;
}) {
  return (
    <form method="get" action={action} aria-label="Filters">
      {Object.entries(hiddenFields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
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
  );
}

// The Assignments pop-out panel of the selected grant. Shared by By Grant and the record pages (AB#ST-010, criterion 2).
// closeHref is the page the Close link returns to (the same filters, without the selected grant).
export function AssignmentsPanel({
  selected,
  assignments,
  selectedUpdatedAt,
  closeHref,
}: {
  selected: GrantRow;
  assignments: Assignment[];
  selectedUpdatedAt: string;
  closeHref: string;
}) {
  return (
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
      <a href={closeHref}>Close</a>
    </aside>
  );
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
      <GrantFilterForm filters={filters} action="/grants" />
      <GrantsGrid
        caption="Grants that are not closed"
        grants={grants}
        selectedId={selected?.id}
        rowHref={(id) => `/grants${queryFor(filters, id)}`}
      />
      {selected && (
        <AssignmentsPanel
          selected={selected}
          assignments={assignments}
          selectedUpdatedAt={selectedUpdatedAt}
          closeHref={`/grants${queryFor(filters)}`}
        />
      )}
    </main>
  );
}
