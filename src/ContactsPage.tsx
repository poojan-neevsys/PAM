import { ContactActions } from './ContactActions';
import { isContactEditEnabled } from './featureFlags';
import type { Contact } from './contactStore';
import { Pager, defaultPageSize, gridPaging } from './Pager';
import type { GridPaging } from './Pager';

export interface ContactsPageProps {
  contacts?: Contact[];
  mode?: 'add' | 'edit';
  selectedId?: number;
  error?: string;
  onAddRecipientContact?: () => void;
  onEditContact?: () => void;
  query?: string;
  sort?: SortKey | 'name';
  dir?: 'asc' | 'desc';
  // AB#ST-013, FR-GRID-03: builds the paging of the filtered rows (the server reads the page and size from the query).
  pagingFor?: (total: number) => GridPaging;
}

export type SortKey = 'firstName' | 'lastName' | 'email';

// Same rule as contactStore.splitName (kept local so this component has no database import).
function namesOf(c: Contact): { firstName: string; lastName: string } {
  if (c.firstName !== undefined || c.lastName !== undefined) return { firstName: c.firstName ?? '', lastName: c.lastName ?? '' };
  const t = (c.name ?? '').trim();
  const i = t.search(/\s/);
  return i < 0 ? { firstName: t, lastName: '' } : { firstName: t.slice(0, i), lastName: t.slice(i).trim() };
}

// Case-insensitive; blank values always last, whichever the direction.
function cmpText(a: string, b: string, dir: 1 | -1): number {
  const x = a.trim().toLowerCase();
  const y = b.trim().toLowerCase();
  if (x === '' && y === '') return 0;
  if (x === '') return 1;
  if (y === '') return -1;
  return dir * (x < y ? -1 : x > y ? 1 : 0);
}

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'firstName', label: 'First Name' },
  { key: 'lastName', label: 'Last Name' },
  { key: 'email', label: 'Email' },
];

// ST-001 AC1/AC2: the page mounts the actions and never overrides the
// pam.feature.contactEdit switch, so actions and forms are hidden when it is off.
export function ContactsPage({
  contacts = [],
  mode,
  selectedId,
  error,
  onAddRecipientContact,
  onEditContact,
  query = '',
  sort = 'firstName',
  dir = 'asc',
  pagingFor,
}: ContactsPageProps) {
  const enabled = isContactEditEnabled();
  const needle = query.trim().toLowerCase();
  const key: SortKey = sort === 'lastName' || sort === 'email' ? sort : 'firstName';
  const d = dir === 'desc' ? -1 : 1;
  // Each row with its split names; the other name breaks ties.
  const withNames = contacts.map((c) => ({ c, ...namesOf(c) }));
  const rows = withNames
    .filter(({ c, firstName, lastName }) =>
      needle === '' ||
      firstName.toLowerCase().includes(needle) ||
      lastName.toLowerCase().includes(needle) ||
      `${firstName} ${lastName}`.trim().toLowerCase().includes(needle) ||
      (c.name ?? '').toLowerCase().includes(needle) ||
      c.email.toLowerCase().includes(needle))
    .sort((a, b) => {
      const order: [string, string][] =
        key === 'lastName'
          ? [[a.lastName, b.lastName], [a.firstName, b.firstName]]
          : key === 'email'
            ? [[a.c.email, b.c.email], [a.firstName, b.firstName], [a.lastName, b.lastName]]
            : [[a.firstName, b.firstName], [a.lastName, b.lastName]];
      for (const [x, y] of order) {
        const r = cmpText(x, y, d);
        if (r !== 0) return r;
      }
      return 0;
    });
  const selected = contacts.find((c) => c.id === selectedId);
  const showForm = enabled && (mode === 'add' || (mode === 'edit' && selected !== undefined));
  const formAction = mode === 'edit' && selected ? `/contacts/${selected.id}` : '/contacts';
  const values = mode === 'edit' && selected ? selected : { name: '', email: '' };
  // AB#ST-013, FR-GRID-03: the grid shows one page of the filtered, sorted rows, with its paging controls below.
  const paging = pagingFor ? pagingFor(rows.length) : gridPaging(new URLSearchParams(), '/', rows.length, defaultPageSize('other'));
  const shownRows = rows.slice(paging.win.start, paging.win.end);

  return (
    <main>
      <h1>Contacts</h1>
      <form method="get" action="/" aria-label="Filters">
        <p>
          <label htmlFor="filter-q">Search name or email</label>{' '}
          {/* AB#ST-011, criterion 1 (FR-GRID-01): keyword search box placeholder. */}
          <input id="filter-q" name="q" type="text" maxLength={100} placeholder="Search using keywords..." defaultValue={query} />
        </p>
        <input type="hidden" name="order" value={`${key}:${dir === 'desc' ? 'desc' : 'asc'}`} />
        <button type="submit">Apply filters</button>
      </form>
      <form method="get" action="/">
        <input type="hidden" name="q" value={query} />
        {/* AC1-AC4: table (scrolls horizontally on small screens) with an empty state. */}
        {/* Striped rows, hover highlight, fonts and colors come from the shared PAM_CSS (layout.ts). */}
        <div className="table-scroll">
          <table className="contacts-table">
            <caption>{query ? `Contacts matching "${query}"` : 'All contacts'}</caption>
            <thead>
              <tr>
                {enabled && <th scope="col">Select</th>}
                {/* Clicking a header sorts A-Z, again Z-A; the button gives Enter/Space support. */}
                {COLUMNS.map((col) => {
                  const active = col.key === key;
                  const next = active && dir !== 'desc' ? 'desc' : 'asc';
                  return (
                    <th
                      key={col.key}
                      scope="col"
                      className="sortable"
                      aria-sort={active ? (dir === 'desc' ? 'descending' : 'ascending') : 'none'}
                    >
                      <button type="submit" name="order" value={`${col.key}:${next}`} className="sort-button">
                        {col.label}
                        {active && <span aria-hidden="true"> {dir === 'desc' ? '▼' : '▲'}</span>}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {shownRows.map(({ c, firstName, lastName }) => (
                <tr key={c.id}>
                  {enabled && (
                    <td>
                      <input
                        type="radio"
                        name="id"
                        value={c.id}
                        id={`contact-${c.id}`}
                        aria-label={`Select ${c.name}`}
                        defaultChecked={c.id === selectedId}
                      />
                    </td>
                  )}
                  <td>{firstName.trim() === '' ? '—' : firstName}</td>
                  <td>{lastName.trim() === '' ? '—' : lastName}</td>
                  <td>{c.email}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && (
          <p role="status">
            {contacts.length === 0
              ? 'No contacts yet. Add a contact to get started.'
              : 'No contacts match your search. Try a different name or email.'}
          </p>
        )}
        <ContactActions
          onAddRecipientContact={onAddRecipientContact}
          onEditContact={onEditContact}
        />
      </form>
      {/* AB#ST-013, FR-GRID-03: paging controls, the count and rows per page. Outside the form above (a Pager is a form). */}
      <Pager idPrefix="contacts" label="Contacts pages" total={rows.length} {...paging} />
      {enabled && <a href="/recipient-contacts/new">Add Recipient Contact (multi-step)</a>}
      {error && <p role="alert" id="contact-error">{error}</p>}
      {showForm && (
        <form method="post" action={formAction} aria-label={mode === 'edit' ? 'Edit Contact' : 'Add Recipient Contact'}>
          <p>
            <label htmlFor="contact-name">Name</label>{' '}
            <input
              id="contact-name"
              name="name"
              type="text"
              required
              maxLength={200}
              defaultValue={values.name}
              aria-describedby={error ? 'contact-error' : undefined}
              autoFocus
            />
          </p>
          <p>
            <label htmlFor="contact-email">Email</label>{' '}
            <input
              id="contact-email"
              name="email"
              type="email"
              required
              maxLength={254}
              defaultValue={values.email}
              aria-describedby={error ? 'contact-error' : undefined}
            />
          </p>
          <button type="submit">Save</button>
        </form>
      )}
    </main>
  );
}
