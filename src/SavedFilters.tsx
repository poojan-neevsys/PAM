// AB#ST-022, FR-FLT-04: "Manage My Filters" lists the signed-in user's saved filters. A star sets or unsets the default
// (only one default), a delete icon opens the "Delete Filter" pop-up (POP-14) which deletes the filter on Delete.
// Every value is rendered by React (escaped); no raw HTML is used.

export interface ManagedSavedFilter {
  id: number;
  name: string;
  isDefault: boolean;
}

export interface SavedFiltersPageProps {
  // The user's saved filters, oldest first.
  filters: ManagedSavedFilter[];
  // Status message after a change ("" when none).
  notice: string;
  // AB#ST-022, POP-14: the filter whose delete pop-up is open (?delete=<id>); undefined when no pop-up is shown.
  deleting?: ManagedSavedFilter;
}

const overlayStyle = {
  position: 'fixed' as const,
  inset: 0,
  background: 'rgba(0, 0, 0, 0.4)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
};

const dialogStyle = { background: '#fff', padding: '1.5rem', maxWidth: '32rem', width: '100%', borderRadius: '4px' };

export function SavedFiltersPage({ filters, notice, deleting }: SavedFiltersPageProps) {
  return (
    <main>
      <h1>Manage My Filters</h1>
      {notice !== '' && <p role="status">{notice}</p>}
      <p>
        <a href="/grants">Back to Contacts - By Grant</a>
      </p>
      {filters.length === 0 ? (
        <p>You have no saved filters.</p>
      ) : (
        <table>
          <caption>My saved filters for Contacts - By Grant</caption>
          <thead>
            <tr>
              <th scope="col">Filter name</th>
              <th scope="col">Default</th>
              <th scope="col">Delete</th>
            </tr>
          </thead>
          <tbody>
            {filters.map((f) => (
              <tr key={f.id}>
                <td>{f.name}</td>
                <td>
                  {/* AB#ST-022, criteria 2-3: the star sets this filter as the only default, or unsets it. */}
                  <form method="post" action="/saved-filters/default">
                    <input type="hidden" name="id" value={f.id} />
                    <button
                      type="submit"
                      aria-label={f.isDefault ? `Remove ${f.name} as default filter` : `Set ${f.name} as default filter`}
                      title={f.isDefault ? 'Default filter (click to unset)' : 'Set as default filter'}
                    >
                      <span aria-hidden="true">{f.isDefault ? '★' : '☆'}</span>
                    </button>
                  </form>
                </td>
                <td>
                  {/* AB#ST-022, AC4: the delete icon opens the Delete Filter pop-up. */}
                  <a href={`/saved-filters?delete=${f.id}`} aria-label={`Delete saved filter ${f.name}`} title="Delete">
                    <span aria-hidden="true">&#x1F5D1;</span>
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {deleting !== undefined && (
        <div style={overlayStyle}>
          <section role="dialog" aria-modal={true} aria-labelledby="delete-filter-title" style={dialogStyle}>
            <h2 id="delete-filter-title">Delete Filter</h2>
            <p>{`Delete saved filter ${deleting.name}?`}</p>
            {/* AB#ST-022, AC6: Cancel keeps the filter (back to the list without a change). */}
            <form method="get" action="/saved-filters" style={{ display: 'inline' }}>
              <button type="submit" autoFocus>Cancel</button>
            </form>{' '}
            {/* AB#ST-022, AC5: Delete removes the filter. */}
            <form method="post" action="/saved-filters/delete" style={{ display: 'inline' }}>
              <input type="hidden" name="id" value={deleting.id} />
              <button type="submit">Delete</button>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
