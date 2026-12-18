import { GRANT_ROLES, filterValues, grantRoleLabel } from './contactStore';
import { isContactEditEnabled } from './featureFlags';
import { grantDetailHref, recipientDetailHref } from './RecordLinks';
import { CloseIconLink, ContactsViewTabs, ITEM_COUNT_STYLE, MultiFilterSelect } from './ContactsByGrant';
import { FilterIconButtons, FilterSearchBox } from './gridControls';
import { formatStoredDate } from './dataFreshness';
import type { Assignment, RecipientFilters, RecipientRow } from './contactStore';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { NoItemsMessage, Pager, pageParams } from './Pager';
import type { GridPaging } from './Pager';
import { RecipientMetricsPanel } from './RecipientMetricsView';
import type { RecipientMetricsData } from './recipientMetrics';

export interface ContactsByRecipientProps {
  recipients?: RecipientRow[];
  // AB#ST-023, criteria 1-2 (FR-REC-01): the metric tiles and charts of the Recipients page. Without it no panel is shown.
  metrics?: RecipientMetricsData;
  filters?: RecipientFilters;
  expanded?: string[];
  selected?: string;
  assignmentsByFain?: { fain: string; assignments: Assignment[] }[];
  // AB#ST-003, criterion 1: the assignments of each grant (by grant id). Not drawn: the role cells are plain text (criterion 6).
  assignmentsByGrant?: Map<number, Assignment[]>;
  // AB#ST-012, FR-GRID-02: the choices of each filter (by filter name).
  options?: Record<string, string[]>;
  // AB#ST-013, FR-GRID-03: the page of recipients shown, with its paging controls. Without it every recipient is shown.
  paging?: GridPaging;
  // AB#FIX-05, criterion 3: the page the links of this view go to (the Contacts By Recipient page, or Recipient Detail's default).
  path?: string;
  // AB#PAM-10, criterion 9 (FR-GRID-01): the keyword the recipients are searched by (already applied to `recipients`).
  keyword?: string;
  // AB#PAM-10, criterion 7 (FR-CON-02): the keyword the Assignments panel is searched by (already applied to `assignmentsByFain`).
  panelKeyword?: string;
}

// AB#FIX-05, criterion 3 (FR-CON-02): the Contacts By Recipient page. Its rows open the Assignments panel of the recipient.
export const CONTACTS_BY_RECIPIENT_PATH = '/contacts-by-recipient';

// AB#ST-006, criteria 1-3 (00-shared.md, Filter bar): the filter rows wrap; the icon buttons sit at the end of the first row.
const FILTER_ROW_STYLE = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 6 } as const;
// AB#PAM-10, criterion 8: the page action buttons sit at the top right of the page.
const TOP_ACTIONS_STYLE = { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' } as const;

// AB#ST-012, FR-GRID-02: each Recipients filter is a multi-select.
const FILTER_FIELDS: { name: keyof RecipientFilters; label: string }[] = [
  { name: 'recipient', label: 'Recipient' },
  { name: 'portfolio', label: 'Portfolio' },
  { name: 'region', label: 'Region' },
  { name: 'grantProgram', label: 'Grant Program' },
  { name: 'programOffice', label: 'Program Office' },
  // AB#ST-012, FR-GRID-02: State/Territory and Business Type multi-selects.
  { name: 'recipientState', label: 'State/Territory' },
  { name: 'businessType', label: 'Business Type' },
];

function queryFor(filters: RecipientFilters, expanded: string[], selected?: string, base: Record<string, string> = {}): string {
  const p = new URLSearchParams(base);
  for (const f of FILTER_FIELDS) {
    // AB#ST-012, FR-GRID-02: one parameter per selected value.
    for (const x of filterValues(filters[f.name])) p.append(f.name, x);
  }
  for (const e of expanded) p.append('expand', e);
  if (selected !== undefined) p.set('recipient_open', selected);
  const s = p.toString();
  return s ? `?${s}` : '';
}

// AB#PAM-10, criterion 6 (FR-CON-02): the role cells are plain text, one name per line, and an en dash when no contact holds the
// role. Only the FAIN and the recipient name are links on this grid.
function Names({ names }: { names: string[] }) {
  // AB#ST-008, criterion 1: no contact in this role shows an en dash.
  if (names.length === 0) return <>{EMPTY_VALUE}</>;
  return (
    <>
      {names.map((n, i) => (
        <span key={`${i}-${n}`} style={{ display: 'block' }}>{n}</span>
      ))}
    </>
  );
}

// AB#PAM-10, criterion 11 (FR-CON-02): a recipient with no name shows "[No Recipient Name] for UEI {UEI}".
export function recipientDisplayName(r: { name: string; uei?: string }): string {
  return r.name.trim() === '' ? `[No Recipient Name] for UEI ${(r.uei ?? '').trim()}`.trimEnd() : r.name;
}

// AB#PAM-10, criterion 7 (FR-CON-02): does an assignment match the Assignments panel keyword (case-insensitive, part of a value).
function panelMatches(fain: string, a: Assignment, needle: string): boolean {
  if (needle === '') return true;
  return [fain, a.name, a.phone, a.email, grantRoleLabel(a.role)].some((v) => (v ?? '').toLowerCase().includes(needle));
}

// ST-003 AC1-AC5: By Recipient view with expandable grant lines and Assignments panel.
export function ContactsByRecipient({
  recipients = [],
  filters = {},
  expanded = [],
  selected,
  assignmentsByFain = [],
  options = {},
  paging,
  metrics,
  path = '/recipients',
  keyword = '',
  panelKeyword = '',
}: ContactsByRecipientProps) {
  // AB#ST-013, FR-GRID-03: one page of the recipients (all of them without paging); links keep the page.
  const shownRecipients = paging ? recipients.slice(paging.win.start, paging.win.end) : recipients;
  const base = pageParams(paging);
  // AB#ST-003, criterion 1: grant ids of the selected recipient, so each FAIN in its Assignments panel opens Grant Detail.
  const grantIdByFain = new Map<string, number>();
  for (const g of recipients.find((r) => r.name === selected)?.grants ?? []) grantIdByFain.set(g.fain, g.id);

  // AB#PAM-10, criterion 7 (FR-CON-02): the panel rows, sorted by FAIN, filtered by the panel keyword.
  const panelNeedle = panelKeyword.trim().toLowerCase();
  const panelRows = [...assignmentsByFain]
    .sort((x, y) => x.fain.localeCompare(y.fain))
    .flatMap((grp) => grp.assignments
      .filter((a) => panelMatches(grp.fain, a, panelNeedle))
      .map((a) => ({ fain: grp.fain, a })));
  // The panel's search, export and refresh keep the list's own state (filters, keyword, page and selected recipient).
  const listParams = new URLSearchParams(queryFor(filters, expanded, selected, base).replace(/^\?/, ''));
  if (keyword) listParams.set('q', keyword);
  const panelHiddenFields = [...listParams.entries()].filter(([k]) => k !== 'pq');
  const panelQuery = (pq: string): string => {
    const p = new URLSearchParams(listParams);
    if (pq) p.set('pq', pq);
    const s = p.toString();
    return s ? `?${s}` : '';
  };

  // The list of recipients: metric tiles, filters, grid and paging.
  const listBlock = (
    <>
      {/* AB#ST-023, criteria 1-2 (FR-REC-01): metric tiles and charts, above the grid. */}
      {metrics && <RecipientMetricsPanel metrics={metrics} />}
      <h2 className="list-title">Contacts List by Recipients</h2>
      <form method="get" action={path} aria-label="Filters">
        {/* AB#ST-006, criteria 1-3 (FR-UI-02, 00-shared.md Filter bar): the keyword search and filter boxes, and at the end of the
            first row the Export, Saved filters and Refresh icon buttons. */}
        <div style={FILTER_ROW_STYLE}>
          {/* AB#PAM-10, criterion 9 (FR-GRID-01): keyword search on the Contacts By Recipient grid. */}
          <FilterSearchBox id="filter-q" name="q" value={keyword} />
          {FILTER_FIELDS.map((f) => (
            <MultiFilterSelect
              key={f.name}
              name={f.name}
              label={f.label}
              selected={filterValues(filters[f.name])}
              options={options[f.name] ?? []}
            />
          ))}
          <FilterIconButtons
            idPrefix="recipients"
            exportHref={`/recipients/export${queryFor(filters, [])}`}
            exportLabel="Export recipients to Excel"
            savedFiltersHref="/saved-filters"
            refreshHref={`${path}${queryFor(filters, expanded, selected, base)}`}
          />
        </div>
        {/* AB#FIX-10, criterion 3: the button label is "Apply Filters" (00-shared.md Filter bar). */}
        <button type="submit">Apply Filters</button>{' '}
        {/* AB#ST-012, criterion 4: Clear Filters returns to the page without filters. */}
        <a id="recipients-clear" href="/recipients">Clear Filters</a>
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
        {shownRecipients.map((r) => {
          const isOpen = expanded.includes(r.name);
          // AB#FIX-05, criterion 3 (FR-CON-02): on the Contacts By Recipient page the row opens the recipient's Assignments panel,
          // grouped by FAIN (?recipient_open=). The row click opens it; the recipient name and the FAIN keep their own links.
          const openHref = path === CONTACTS_BY_RECIPIENT_PATH ? `${path}${queryFor(filters, expanded, r.name, base)}` : undefined;
          return (
            <tbody key={`${r.name}|${r.uei ?? ''}`}>
              {/* AB#ST-012, criterion 1 (00-shared.md Side panel): the row carries the panel link, so Enter or Space opens the panel. */}
              <tr aria-selected={selected === r.name} data-open-panel={openHref === undefined ? undefined : 'true'} data-open-href={openHref}>
                {/* AB#PAM-10, criterion 6 (FR-CON-02): the recipient name is the only link of the cell; the grant lines stay in the
                    list only when the page was opened with them. */}
                <th scope="row">
                  {/* AB#ST-003, criterion 6 / FR-GEN-03: the recipient name opens Recipient Detail. */}
                  <a href={recipientDetailHref(r.name)}>{recipientDisplayName(r)}</a>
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
                    <th scope="row"><a href={grantDetailHref(g.id)}>{g.fain}</a></th>
                    <td></td>
                    {GRANT_ROLES.map((role) => (
                      <td key={role}>
                        <Names names={g.people[role]} />
                      </td>
                    ))}
                  </tr>
                ))}
            </tbody>
          );
        })}
      </table>
      {/* MSG-07 / ST-009, criterion 1: a grid with no rows shows "No items available". */}
      {shownRecipients.length === 0 && <NoItemsMessage />}
      {/* AB#ST-013, FR-GRID-03: paging controls and the count of the recipients. */}
      {paging && <Pager idPrefix="recipients" label="Recipients pages" total={recipients.length} {...paging} />}
    </>
  );

  // AB#ST-012, criteria 1-2 (00-shared.md Side panel): the Assignments panel, beside the list while a recipient is open.
  // AB#PAM-10, criteria 7 and 10 (FR-CON-02): the panel has a FAIN column first, the dates, its own keyword search, export and refresh.
  const assignmentsPanel = selected !== undefined ? (
    <aside role="dialog" aria-labelledby="assignments-title" id="assignments-panel">
      <CloseIconLink href={`${path}${queryFor(filters, expanded, undefined, base)}`} />
      {/* AB#ST-022, AC1 (10-13 spec): the panel is titled "Assignments". */}
      <h2 id="assignments-title">Assignments</h2>
      <a href={`/send-email?recipient=${encodeURIComponent(selected)}`}>Send Email</a>
      {/* AB#PAM-10, criterion 7: the panel's own keyword search (pq), export and refresh. */}
      <form method="get" action={path} aria-label="Assignments search">
        {panelHiddenFields.map(([k, v], i) => (
          <input key={`${k}-${i}`} type="hidden" name={k} value={v} />
        ))}
        <FilterSearchBox id="assignments-pq" name="pq" value={panelKeyword} />
      </form>
      <p>
        {/* AB#PAM-10, criterion 7 (FR-CON-02): the panel's export is the assignments of the recipient (not the grants). */}
        <a href={`/contacts-by-recipient/export?recipient=${encodeURIComponent(selected)}`} aria-label="Export assignments" title="Export">
          <span aria-hidden="true">&#x2B07;</span> Export
        </a>{' '}
        <a href={`${path}${panelQuery(panelKeyword)}`} aria-label="Refresh assignments" title="Refresh">Refresh</a>
      </p>
      {/* AB#ST-022, AC1 (10-13 spec, From BY RECIPIENT): FAIN, Name, Phone, Email, Role; default sort FAIN ascending. */}
      <table>
        <thead>
          <tr>
            <th scope="col">FAIN</th>
            <th scope="col">Name</th>
            <th scope="col">Phone</th>
            <th scope="col">Email</th>
            <th scope="col">Role</th>
            <th scope="col">Start Date</th>
            <th scope="col">End Date</th>
          </tr>
        </thead>
        <tbody>
          {panelRows.map(({ fain, a }, i) => (
            <tr key={`${fain}-${i}`}>
              <td>{grantIdByFain.has(fain) ? <a href={grantDetailHref(grantIdByFain.get(fain) ?? 0)}>{fain}</a> : orEmptyDash(fain)}</td>
              {/* AB#PAM-10, criterion 6 (FR-CON-02): the panel's name and email are plain text; only the FAIN is a link. */}
              <td>{a.name.trim() === '' ? EMPTY_VALUE : a.name}</td>
              <td>{orEmptyDash(a.phone)}</td>
              <td>{a.email.trim() === '' ? EMPTY_VALUE : a.email}</td>
              {/* AB#PAM-10, criterion 7 (FR-CON-02): role names as the Assignments panel labels them ("GMS Assignment"). */}
              <td>{orEmptyDash(grantRoleLabel(a.role))}</td>
              <td>{formatStoredDate(a.startDate) || EMPTY_VALUE}</td>
              <td>{formatStoredDate(a.endDate) || EMPTY_VALUE}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {panelRows.length === 0 && <NoItemsMessage />}
      {/* 10-13 spec: the item count sits bottom right. */}
      {panelRows.length > 0 && (
        <p style={ITEM_COUNT_STYLE}>
          <strong>{panelRows.length}</strong> items
        </p>
      )}
    </aside>
  ) : null;

  return (
    <main className="recipients-page">
      {/* AB#PAM-10, criterion 8: the action buttons sit at the top of the page (Add Recipient Contact at the top right). */}
      <div style={TOP_ACTIONS_STYLE}>
        <h1>Contacts</h1>
        {isContactEditEnabled() && (
          <a className="btn" href="/recipient-contacts/new">Add Recipient Contact</a>
        )}
      </div>
      {/* AB#ST-021, criterion 1 (FR-UI-08): the BY GRANT, BY RECIPIENT and BY CONTACT tabs, with BY RECIPIENT as the current tab.
          AB#FIX-05, criterion 3: the By Recipient tab is the Contacts By Recipient page, whatever page this view is drawn on. */}
      <ContactsViewTabs current="recipient" />

      {/* AB#ST-012, criteria 1-2 (00-shared.md Side panel): with the Assignments panel open, the list and the panel sit side by side. */}
      {assignmentsPanel === null ? (
        listBlock
      ) : (
        <div className="side-split">
          <div className="side-split-main">{listBlock}</div>
          {assignmentsPanel}
        </div>
      )}
    </main>
  );
}
