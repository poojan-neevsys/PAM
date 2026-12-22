import type { ByContactResult, ContactFilters } from './contactStore';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { NoItemsMessage, Pager, formatCount } from './Pager';
import { FilterIconButtons, FilterRows, FilterSearchBox, GridFilterSelect } from './gridControls';
import type { GridFilterOption } from './gridControls';
import type { GridPaging } from './Pager';
import { EmailLink } from './EmailLink';
import { isContactEditEnabled } from './featureFlags';
import { ReportSortTh } from './ReportGridControls';
import type { ContactSort } from './stores/contacts';
import { displayContactName } from './stores/contactModel';

export interface ContactsByContactProps {
  result?: ByContactResult;
  filters?: ContactFilters;
  scope?: 'active' | 'all';
  // AB#PAM-16, criteria 1-2, 4: the grid's sort (column key and direction); Name ascending by default.
  sort?: ContactSort;
  // AB#ST-013, FR-GRID-03: the page of contact rows shown, with its paging controls. Without it every row is shown.
  paging?: GridPaging;
  // AB#PAM-10, criterion 9 (FR-GRID-01): the keyword search (q); the server has already applied it to `result.rows`.
  keyword?: string;
  // AB#PAM-15, criterion 3 (G-CON-31): the user's saved filters, one navy chip each above the filters.
  savedFilters?: ContactSavedFilter[];
  // AB#PAM-15, criterion 1 (G-CON-32): the choices of each filter box (by filter name); the route supplies them.
  options?: Record<string, string[]>;
}

// AB#PAM-15, criterion 3 (G-CON-31): a saved filter shown as a chip; clicking the chip applies its filter values.
export interface ContactSavedFilter {
  id: number;
  name: string;
  filters: ContactFilters;
}

// AB#PAM-14, U-09.6 G-CON-40 (AC5, AC7): the By Contact grid pages 25 rows at a time; there is no rows-per-page choice.
export const BY_CONTACT_PAGE_SIZE = 25;

// AB#PAM-14, U-09.6 G-CON-37 (AC2): the Name link opens Contact Detail; a grantor contact carries type=grantor.
export const contactDetailHrefFor = (name: string, email: string, grantor: boolean, scope: 'active' | 'all'): string =>
  `/contact-detail?name=${encodeURIComponent(name)}&email=${encodeURIComponent(email)}${grantor ? '&type=grantor' : ''}&scope=${scope}`;

// AB#PAM-10, criterion 9 (FR-GRID-01): keyword match over a contact's name, email, phone, job title, organization and source
// (case-insensitive, part of a value). An empty keyword matches every contact.
export function contactMatchesKeyword(
  c: { name: string; email: string; phone: string; jobTitle: string; organization: string; source: string },
  keyword: string
): boolean {
  const needle = keyword.trim().toLowerCase();
  if (needle === '') return true;
  return [c.name, c.email, c.phone, c.jobTitle, c.organization, c.source].some((v) => (v ?? '').toLowerCase().includes(needle));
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

// AB#PAM-14, U-09.6 G-CON-42 (AC9): the Source System Breakdown palette, in Appian order.
const DONUT_COLORS = ['#507847', '#82C272', '#00A88F', '#0087AC', '#005FAA', '#26448C', '#323B81'];

// AB#PAM-14, U-09.6 G-CON-42 (AC9, AC10): the donut is about 140px; its legend sits to the right with a round dot and
// "Label (count)" per source, and each segment has a hover title "Label count".
function Donut({ data }: { data: { source: string; count: number }[] }) {
  const total = data.reduce((s, d) => s + d.count, 0);
  const r = 40;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px' }}>
      <svg viewBox="0 0 100 100" width="140" height="140" role="img" aria-label="Source System Breakdown" style={{ flex: 'none' }}>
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
                stroke={DONUT_COLORS[i % DONUT_COLORS.length]}
                strokeWidth="16"
                strokeDasharray={`${len} ${c - len}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 50 50)"
              >
                <title>{`${orEmptyDash(d.source)} ${d.count}`}</title>
              </circle>
            );
            offset += len;
            return el;
          })}
      </svg>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, flex: '1 1 120px', minWidth: 0, fontSize: '11px' }}>
        {data.map((d, i) => (
          <li key={d.source} style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', marginBottom: '4px' }}>
            <span
              aria-hidden="true"
              style={{ flex: 'none', width: '9px', height: '9px', marginTop: '3px', borderRadius: '50%', background: DONUT_COLORS[i % DONUT_COLORS.length] }}
            />
            <span style={{ overflowWrap: 'anywhere' }}>
              {orEmptyDash(d.source)} ({formatCount(d.count)})
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// AB#PAM-15, criterion 3 (G-CON-31): the link that applies a saved filter (its values, with the current scope).
const savedFilterChipHref = (f: ContactFilters, scope: 'active' | 'all'): string => {
  const p = new URLSearchParams({ scope });
  for (const t of TEXT_FILTERS) {
    const v = f[t.name] ?? '';
    if (v !== '') p.set(t.name, v);
  }
  if (f.contactType) p.set('contactType', f.contactType);
  return `/contacts-by-contact?${p.toString()}`;
};

// ST-004 AC1-AC3: By Contact view with Active/All toggle, filters and right rail.
// AB#ST-023, criterion 1 (FR-UI-09): "Contacts List" card on the left; "Contact Stats" tiles and the
// "Source System Breakdown" donut stacked on the right.
export function ContactsByContact({
  result = {
    rows: [],
    stats: { totalGrantorContacts: 0, totalRecipientContacts: 0, averageContactsPerRecipient: 0 },
    sourceBreakdown: [],
  },
  filters = {},
  scope = 'active',
  paging,
  keyword = '',
  savedFilters = [],
  options = {},
  sort = { key: 'name', dir: 'asc' },
}: ContactsByContactProps) {
  // AB#ST-013, FR-GRID-03: one page of the contact rows (all of them without paging).
  const rows = paging ? result.rows.slice(paging.win.start, paging.win.end) : result.rows;
  // AB#PAM-15, criterion 1 (G-CON-32): the choices of a filter box; a value already picked is kept in the list.
  const choicesFor = (name: keyof ContactFilters): GridFilterOption[] => {
    const current = filters[name] ?? '';
    const values = [...(options[name] ?? [])];
    if (current !== '' && !values.includes(current)) values.push(current);
    return values.map((v) => ({ value: v, label: v }));
  };
  // AB#PAM-15, criterion 1 (G-CON-32): one filter box of the shared filter bar (applies on pick).
  const filterBox = (name: keyof ContactFilters, label: string) => (
    <GridFilterSelect id={`filter-${name}`} name={name} label={label} options={choicesFor(name)} selected={filters[name] ?? ''} />
  );
  // AB#ST-025, criterion 1 (FR-EXP-01): the export downloads the contacts that match the scope and filters (every page).
  const exportParams = new URLSearchParams({ scope });
  for (const f of TEXT_FILTERS) {
    const v = filters[f.name] ?? '';
    if (v !== '') exportParams.set(f.name, v);
  }
  if (filters.contactType) exportParams.set('contactType', filters.contactType);
  // The Refresh link keeps the keyword as well (the export does not take it).
  const refreshParams = new URLSearchParams(exportParams);
  if (keyword.trim() !== '') refreshParams.set('q', keyword);
  // AB#PAM-16, criterion 4: a header click keeps the search, the filters and the scope; the page is left out, so it goes back to page 1.
  const sortBase = `/contacts-by-contact?${refreshParams.toString()}`;
  return (
    <main>
      {/* AB#PAM-10, criterion 8: the page title on the left, the action buttons at the top right. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem' }}>
        <h1 style={{ margin: 0 }}>Contacts - By Contact</h1>
        <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
          {/* AB#PAM-14, U-01 G-CON-06 (AC10): the outlined button with the tooltip; shown only when the contact-edit switch is on. */}
          {isContactEditEnabled() && (
            <a href="/recipient-contacts/new" className="btn-outline" title="Add Recipient Contact">
              ADD RECIPIENT CONTACT
            </a>
          )}
        </div>
      </div>
      {/* AB#ST-021, criterion 1 (FR-UI-08): BY GRANT, BY RECIPIENT and BY CONTACT tabs replace the sidebar links. */}
      <nav className="view-tabs" aria-label="Contacts views">
        <a href="/contacts-by-grant">By Grant</a>
        <a href="/contacts-by-recipient">By Recipient</a>
        <a href="/contacts-by-contact" className="active" aria-current="page">By Contact</a>
      </nav>
      <div style={{ display: 'flex', flexWrap: 'nowrap', alignItems: 'flex-start', gap: '24px' }}>
        {/* AB#ST-023, criterion 1: the "Contacts List" card on the left (about 73% of the width). */}
        <section className="card" aria-labelledby="contacts-list-heading" style={{ flex: '0 0 calc(73% - 12px)', minWidth: 0 }}>
          <h2 id="contacts-list-heading">Contacts List</h2>
          {/* AB#PAM-15, criterion 3 (G-CON-31): the MY FILTERS label, then one navy chip per saved filter, above the filters. */}
          <div style={{ marginBottom: 8 }}>
            <div id="my-filters-label" style={{ fontSize: '11px', fontWeight: 700, marginBottom: 4 }}>MY FILTERS</div>
            <div role="group" aria-labelledby="my-filters-label" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {savedFilters.map((f) => (
                <a
                  key={f.id}
                  href={savedFilterChipHref(f.filters, scope)}
                  style={{ display: 'inline-block', background: '#264A64', color: '#FFFFFF', padding: '4px 10px', fontSize: '12px', textDecoration: 'none' }}
                >
                  {f.name}
                </a>
              ))}
            </div>
          </div>
          <form method="get" action="/contacts-by-contact" aria-label="Filters">
            {/* AB#PAM-15, criteria 1-3 (G-CON-32, AC1-AC3): the shared filter bar. Row 1: the keyword search (SEARCH), PORTFOLIO, REGION,
                GRANT PROGRAM, then the Saved filters and Refresh icon buttons. Row 2: PROGRAM OFFICE, CONTACT TYPE, RECIPIENT, SOURCE.
                Row 3: ORGANIZATION. Each box submits the form when a value is picked (no Apply button).
                AB#PAM-14, U-09.6 G-CON-34 (AC1): By Contact has no Export icon (no exportHref). */}
            <FilterRows
              columns={4}
              cells={[
                <FilterSearchBox id="contacts-q" name="q" value={keyword} />,
                filterBox('portfolio', 'Portfolio'),
                filterBox('region', 'Region'),
                filterBox('grantProgram', 'Grant Program'),
                filterBox('programOffice', 'Program Office'),
                filterBox('contactType', 'Contact Type'),
                filterBox('recipient', 'Recipient'),
                filterBox('source', 'Source'),
                filterBox('organization', 'Organization'),
              ]}
              icons={(
                <FilterIconButtons
                  idPrefix="contacts"
                  savedFiltersHref="/saved-filters"
                  refreshHref={`/contacts-by-contact?${refreshParams.toString()}`}
                />
              )}
            />
            {/* AB#PAM-16, criterion 4: a search or filter change keeps the current sort. */}
            <input type="hidden" name="sort" value={sort.key} />
            <input type="hidden" name="dir" value={sort.dir} />
            <fieldset>
              <legend>Show</legend>
              <label>
                <input type="radio" name="scope" value="active" defaultChecked={scope === 'active'} /> Active
              </label>{' '}
              <label>
                <input type="radio" name="scope" value="all" defaultChecked={scope === 'all'} /> All
              </label>
            </fieldset>
          </form>
          {/* AB#PAM-14, U-09.6 G-CON-40 (AC7): data-no-count keeps the script from adding an "N items" line under the grid. */}
          <table style={{ width: '100%' }} data-no-count>
            <caption>{scope === 'all' ? 'All contacts' : 'Active contacts'}</caption>
            <thead>
              <tr>
                {/* AB#PAM-14, U-09.6 G-CON-37 (AC2): the default sort is Name ascending, shown by the up arrow.
                    AB#PAM-16, criteria 1-2: every column is a sort header (the shared ReportSortTh); only the active one shows an arrow. */}
                <ReportSortTh label="Name" sortKey="name" sort={sort} base={sortBase} />
                <ReportSortTh label="Phone" sortKey="phone" sort={sort} base={sortBase} />
                <ReportSortTh label="Email" sortKey="email" sort={sort} base={sortBase} />
                <ReportSortTh label="Job Title" sortKey="jobTitle" sort={sort} base={sortBase} />
                <ReportSortTh label="Contact Type" sortKey="contactType" sort={sort} base={sortBase} />
                <ReportSortTh label="Organization" sortKey="organization" sort={sort} base={sortBase} />
                <ReportSortTh label="Source" sortKey="source" sort={sort} base={sortBase} />
                <ReportSortTh label="Status" sortKey="status" sort={sort} base={sortBase} />
              </tr>
            </thead>
            <tbody>
              {rows.map((c, i) => (
                <tr key={i}>
                  {/* AB#PAM-14, U-09.6 G-CON-37 (AC2): the name opens Contact Detail. */}
                  {/* AB#PAM-16, criterion 1-2: a system-id name shows the email (or a dash); the link to Contact Detail stays. */}
                  <td>
                    {c.name.trim() === '' ? (
                      EMPTY_VALUE
                    ) : (
                      <a href={contactDetailHrefFor(c.name, c.email, c.contactType === 'Grantor', scope)}>
                        {orEmptyDash(displayContactName(c.name, c.email))}
                      </a>
                    )}
                  </td>
                  <td>{orEmptyDash(c.phone)}</td>
                  {/* AB#PAM-14, U-09.6 G-CON-38 (AC3): the email is a mailto link with a dotted underline. */}
                  <td>
                    {c.email.trim() === '' ? (
                      EMPTY_VALUE
                    ) : (
                      <EmailLink address={c.email} style={{ textDecoration: 'underline dotted' }} />
                    )}
                  </td>
                  {/* AB#PAM-14, U-09.6 G-CON-39 (AC4): the stored job title, uppercase; an en dash when none. */}
                  <td>{orEmptyDash(c.jobTitle)}</td>
                  <td>{orEmptyDash(c.contactType)}</td>
                  <td>{orEmptyDash(c.organization)}</td>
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
          {/* AB#ST-013, FR-GRID-03: paging controls. AB#PAM-14, U-09.6 G-CON-40 (AC5-AC7): the Appian footer, bottom right. */}
          {paging && <Pager idPrefix="contacts" label="Contacts pages" total={result.rows.length} appianFooter {...paging} />}
        </section>
        {/* AB#ST-023, criterion 1: the right stack holds the "Contact Stats" tiles and the "Source System Breakdown" donut.
            AB#PAM-15, criterion 2 (G-CON-30): the right column is about 26% of the width; "Contact Stats" sits on top and
            "Source System Breakdown" under it. */}
        <aside aria-label="Contact Stats" style={{ flex: '0 0 calc(26% - 12px)', display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: '16px', minWidth: 0 }}>
          <section className="card" aria-labelledby="contact-stats-heading" style={{ minWidth: 0 }}>
            <h2 id="contact-stats-heading">Contact Stats</h2>
            {/* AB#PAM-14, U-09.6 G-CON-41 (AC8): the two totals side by side, with thousands separators; the average is a third tile
                under them (decision). */}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '12px' }}>
              {[
                { label: 'Total Grantor Contacts', value: result.stats.totalGrantorContacts, wide: false },
                { label: 'Total Recipient Contacts', value: result.stats.totalRecipientContacts, wide: false },
                { label: 'Average Contacts per Recipient', value: result.stats.averageContactsPerRecipient, wide: true },
              ].map((tile) => (
                <div
                  key={tile.label}
                  className="stat-tile"
                  style={{
                    border: '1px solid #D4D4D4', borderRadius: 0, padding: '10px', minHeight: '84px', boxSizing: 'border-box', background: '#FFFFFF',
                    ...(tile.wide ? { gridColumn: '1 / -1' } : {}),
                  }}
                >
                  <div style={{ fontSize: '11px', color: '#6B6B6B' }}>{tile.label}</div>
                  <div style={{ fontSize: '20px', fontWeight: 700, color: '#264A64' }}>{formatCount(tile.value)}</div>
                </div>
              ))}
            </div>
          </section>
          <section className="card" aria-labelledby="source-breakdown-heading" style={{ minWidth: 0 }}>
            <h2 id="source-breakdown-heading">Source System Breakdown</h2>
            <Donut data={result.sourceBreakdown} />
          </section>
        </aside>
      </div>
    </main>
  );
}
