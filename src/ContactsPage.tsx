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
}: ContactsPageProps) {
  const enabled = isContactEditEnabled();
  const selected = contacts.find((c) => c.id === selectedId);
  const showForm = enabled && (mode === 'add' || (mode === 'edit' && selected !== undefined));
  const formAction = mode === 'edit' && selected ? `/contacts/${selected.id}` : '/contacts';
  const values = mode === 'edit' && selected ? selected : { name: '', email: '' };

  return (
    <main>
      <h1>Contacts</h1>
      <form method="get" action="/">
        <ul>
          {contacts.map((c) => (
            <li key={c.id}>
              {enabled && (
                <input
                  type="radio"
                  name="id"
                  value={c.id}
                  id={`contact-${c.id}`}
                  defaultChecked={c.id === selectedId}
                />
              )}
              <label htmlFor={`contact-${c.id}`}>
                {c.name} ({c.email})
              </label>
            </li>
          ))}
        </ul>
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
