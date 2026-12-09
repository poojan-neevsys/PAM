import { ContactActions } from './ContactActions';
import { isContactEditEnabled } from './featureFlags';
import type { Contact } from './contactStore';

export interface ContactsPageProps {
  contacts?: Contact[];
  mode?: 'add' | 'edit';
  selectedId?: number;
  error?: string;
  onAddRecipientContact?: () => void;
  onEditContact?: () => void;
  query?: string;
  sort?: 'name' | 'email';
}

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
  sort = 'name',
}: ContactsPageProps) {
  const enabled = isContactEditEnabled();
  const needle = query.trim().toLowerCase();
  const key = sort === 'email' ? 'email' : 'name';
  const rows = contacts
    .filter((c) => needle === '' || c.name.toLowerCase().includes(needle) || c.email.toLowerCase().includes(needle))
    .sort((a, b) => a[key].localeCompare(b[key]));
  const selected = contacts.find((c) => c.id === selectedId);
  const showForm = enabled && (mode === 'add' || (mode === 'edit' && selected !== undefined));
  const formAction = mode === 'edit' && selected ? `/contacts/${selected.id}` : '/contacts';
  const values = mode === 'edit' && selected ? selected : { name: '', email: '' };

  return (
    <main>
      <h1>Contacts</h1>
      <form method="get" action="/" aria-label="Filters">
        <p>
          <label htmlFor="filter-q">Search name or email</label>
          <input id="filter-q" name="q" type="text" maxLength={100} defaultValue={query} />
        </p>
        <p>
          <label htmlFor="filter-sort">Sort by</label>
          <select id="filter-sort" name="sort" defaultValue={sort}>
            <option value="name">Name</option>
            <option value="email">Email</option>
          </select>
        </p>
        <button type="submit">Apply filters</button>
      </form>
      <form method="get" action="/">
        {/* AC1-AC4: table (scrolls horizontally on small screens) with an empty state. */}
        {/* Striped rows, hover highlight, fonts and colors come from the shared PAM_CSS (layout.ts). */}
        <div className="table-scroll">
          <table className="contacts-table">
            <caption>{query ? `Contacts matching "${query}"` : 'All contacts'}</caption>
            <thead>
              <tr>
                {enabled && <th scope="col">Select</th>}
                <th scope="col">Name</th>
                <th scope="col">Email</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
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
                  <td>{c.name}</td>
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
