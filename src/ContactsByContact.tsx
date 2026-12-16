import type { ByContactResult, ContactFilters } from './contactStore';
import { EmailLink } from './EmailLink';
import { ValueLink, programOfficeHref, recipientDetailHref } from './RecordLinks';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { NoItemsMessage, Pager } from './Pager';
import { FilterIconButtons } from './gridControls';
import type { GridPaging } from './Pager';

export interface ContactsByContactProps {
  result?: ByContactResult;
  filters?: ContactFilters;
  scope?: 'active' | 'all';
  // AB#ST-013, FR-GRID-03: the page of contact rows shown, with its paging controls. Without it every row is shown.
  paging?: GridPaging;
}

const TEXT_FILTERS: { name: keyof ContactFilters; label: string }[] = [
  { name: 'portfolio', label: 'Portfolio' },
  { name: 'region', label: 'Region' },
  { name: 'grantProgram', label: 'Grant Program' },
  { name: 'programOffice', label: 'Program Office' },
  { name: 'recipient', label: 'Recipient' },
  { name: 'organization', label: 'Organization' },
  { name: 'source', label: 'Source' },
];

const COLORS = ['#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', '#8c564b', '#e377c2'];

// ST-004 AC3: donut drawn with SVG stroke segments; a table gives the same values as text.
function Donut({ data }: { data: { source: string; count: number }[] }) {
  const total = data.reduce((s, d) => s + d.count, 0);
  const r = 40;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <>
      <svg viewBox="0 0 100 100" width="160" height="160" role="img" aria-label="Source System Breakdown">
        {total > 0 &&
          data.map((d, i) => {
            const len = (d.count / total) * c;
            const el = (
              <circle
                key={d.source}
                cx="50"
                cy="50"
                r={r}
                fill="none"
                stroke={COLORS[i % COLORS.length]}
                strokeWidth="16"
                strokeDasharray={`${len} ${c - len}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 50 50)"
              />
            );
            offset += len;
            return el;
          })}
      </svg>
      <table>
        <caption>Source System Breakdown</caption>
        <thead>
          <tr>
            <th scope="col">Source</th>
            <th scope="col">Contacts</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d, i) => (
            <tr key={d.source}>
              <th scope="row">
                {/* AB#ST-008, criterion 1: an empty source in the breakdown table shows an en dash. */}
                <span aria-hidden="true" style={{ color: COLORS[i % COLORS.length] }}>■</span> {orEmptyDash(d.source)}
              </th>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

// ST-004 AC1-AC3: By Contact view with Active/All toggle, filters and right rail.
export function ContactsByContact({
  result = {
    rows: [],
    stats: { totalGrantorContacts: 0, totalRecipientContacts: 0, averageContactsPerRecipient: 0 },
    sourceBreakdown: [],
  },
  filters = {},
  scope = 'active',
  paging,
}: ContactsByContactProps) {
  // AB#ST-013, FR-GRID-03: one page of the contact rows (all of them without paging).
  const rows = paging ? result.rows.slice(paging.win.start, paging.win.end) : result.rows;
  // AB#ST-025, criterion 1 (FR-EXP-01): the export downloads the contacts that match the scope and filters (every page).
  const exportParams = new URLSearchParams({ scope });
  for (const f of TEXT_FILTERS) {
    const v = filters[f.name] ?? '';
    if (v !== '') exportParams.set(f.name, v);
  }
  if (filters.contactType) exportParams.set('contactType', filters.contactType);
  return (
    <main>
      <h1>Contacts - By Contact</h1>
      {/* AB#ST-021, criterion 1 (FR-UI-08): BY GRANT, BY RECIPIENT and BY CONTACT tabs replace the sidebar links. */}
      <nav className="view-tabs" aria-label="Contacts views">
        <a href="/grants">By Grant</a>
        <a href="/contacts-by-recipient">By Recipient</a>
        <a href="/contacts-by-contact" className="active" aria-current="page">By Contact</a>
      </nav>
      <form method="get" action="/contacts-by-contact" aria-label="Filters">
        {/* AB#ST-006, criterion 3 (FR-UI-02, 00-shared.md Filter bar): the Export, Saved filters and Refresh icon buttons at the end of the first row. */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 6 }}>
          <FilterIconButtons
            idPrefix="contacts"
            exportHref={`/contacts-by-contact/export?${exportParams.toString()}`}
            exportLabel="Export contacts to Excel"
            savedFiltersHref="/saved-filters"
            refreshHref={`/contacts-by-contact?${exportParams.toString()}`}
          />
        </div>
        <fieldset>
          <legend>Show</legend>
          <label>
            <input type="radio" name="scope" value="active" defaultChecked={scope === 'active'} /> Active
          </label>{' '}
          <label>
            <input type="radio" name="scope" value="all" defaultChecked={scope === 'all'} /> All
          </label>
        </fieldset>
        {TEXT_FILTERS.slice(0, 4).map((f) => (
          <p key={f.name}>
            <label htmlFor={`filter-${f.name}`}>{f.label}</label>{' '}
            <input id={`filter-${f.name}`} name={f.name} type="text" maxLength={100} defaultValue={filters[f.name] ?? ''} />
          </p>
        ))}
        <p>
          <label htmlFor="filter-contactType">Contact Type</label>{' '}
          <select id="filter-contactType" name="contactType" defaultValue={filters.contactType ?? ''}>
            <option value="">Any</option>
            <option value="Grantor">Grantor</option>
            <option value="Recipient">Recipient</option>
          </select>
        </p>
        {TEXT_FILTERS.slice(4).map((f) => (
          <p key={f.name}>
            <label htmlFor={`filter-${f.name}`}>{f.label}</label>{' '}
            <input id={`filter-${f.name}`} name={f.name} type="text" maxLength={100} defaultValue={filters[f.name] ?? ''} />
          </p>
        ))}
        <button type="submit">Apply filters</button>
      </form>
      <div style={{ display: 'flex', flexWrap: 'nowrap', alignItems: 'flex-start', gap: '24px' }}>
      <table style={{ flex: '1 1 auto' }}>
        <caption>{scope === 'all' ? 'All contacts' : 'Active contacts'}</caption>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Phone</th>
            <th scope="col">Email</th>
            <th scope="col">Job Title</th>
            <th scope="col">Contact Type</th>
            <th scope="col">Organization</th>
            <th scope="col">Source</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c, i) => (
            <tr key={i}>
              <td>
                {/* AB#ST-008, criterion 1: an empty name shows an en dash instead of a link. */}
                {c.name.trim() === '' ? (
                  EMPTY_VALUE
                ) : (
                  <a
                    href={`/contact-detail?name=${encodeURIComponent(c.name)}&email=${encodeURIComponent(c.email)}${
                      c.contactType === 'Grantor' ? '&type=grantor' : ''
                    }`}
                  >
                    {c.name}
                  </a>
                )}
              </td>
              <td>{orEmptyDash(c.phone)}</td>
              <td>{c.email.trim() === '' ? EMPTY_VALUE : <EmailLink address={c.email} />}</td>
              <td>{orEmptyDash(c.jobTitle)}</td>
              <td>{orEmptyDash(c.contactType)}</td>
              {/* AB#ST-003, criterion 6: a recipient contact's organization opens that Recipient Detail. A grantor contact's
                  organization is its program office (listContacts), so it opens the Program Office record (FR-GEN-09) instead. */}
              <td>
                {c.organization.trim() === '' ? (
                  EMPTY_VALUE
                ) : (
                  <ValueLink
                    href={c.contactType === 'Recipient' ? recipientDetailHref(c.organization) : programOfficeHref(c.organization)}
                    value={c.organization}
                  />
                )}
              </td>
              <td>{orEmptyDash(c.source)}</td>
              <td>
                <span aria-hidden="true" style={{ color: c.statusColor }}>●</span> {orEmptyDash(c.status)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* MSG-07 / ST-009, criterion 1: a grid with no rows shows "No items available". */}
      {rows.length === 0 && <NoItemsMessage />}
      <aside aria-label="Contact Stats" style={{ flex: '0 0 260px' }}>
        <h2>Contact Stats</h2>
        <dl>
          <dt>Total Grantor Contacts</dt>
          <dd>{result.stats.totalGrantorContacts}</dd>
          <dt>Total Recipient Contacts</dt>
          <dd>{result.stats.totalRecipientContacts}</dd>
          <dt>Average Contacts per Recipient</dt>
          <dd>{result.stats.averageContactsPerRecipient}</dd>
        </dl>
        <h2>Source System Breakdown</h2>
        <Donut data={result.sourceBreakdown} />
      </aside>
      </div>
      {/* AB#ST-013, FR-GRID-03: paging controls and the count of the contacts. */}
      {paging && <Pager idPrefix="contacts" label="Contacts pages" total={result.rows.length} {...paging} />}
    </main>
  );
}
