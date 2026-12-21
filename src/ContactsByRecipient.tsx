import { GRANT_ROLES, filterValues } from './contactStore';
import { isContactEditEnabled } from './featureFlags';
import { ContactLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import { CloseIconLink, ContactsViewTabs, ITEM_COUNT_STYLE, MultiFilterSelect, assignmentRoleLabel } from './ContactsByGrant';
import { ASSIGNMENT_EMAIL_LINK_STYLE, ASSIGNMENT_NAME_LINK_STYLE, ASSIGNMENTS_TOOLBAR_STYLE } from './contactsByGrant/panels';
import { EmailLink } from './EmailLink';
import { FilterIconButtons, FilterSearchBox } from './gridControls';
import { formatStoredDate } from './dataFreshness';
import type { Assignment, RecipientFilters, RecipientRow } from './contactStore';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { NoItemsMessage, Pager, pageParams } from './Pager';
import type { GridPaging } from './Pager';
import { RecipientMetricsPanel } from './RecipientMetricsView';
import type { RecipientMetricsData } from './recipientMetrics';

export interface ContactsByRecipientProps {
  // AB#PAM-10, criterion 11: each recipient carries its UEI (used by the "[No Recipient Name] for UEI" label).
  recipients?: (RecipientRow & { uei?: string })[];
  // AB#ST-023, criteria 1-2 (FR-REC-01): the metric tiles and charts of the Recipients page. Without it no panel is shown.
  metrics?: RecipientMetricsData;
  filters?: RecipientFilters;
  expanded?: string[];
  selected?: string;
  assignmentsByFain?: { fain: string; assignments: Assignment[] }[];
  // AB#ST-003, criterion 1: the assignments of each grant (by grant id), so each contact name carries its own email.
  assignmentsByGrant?: Map<number, Assignment[]>;
  // AB#ST-012, FR-GRID-02: the choices of each filter (by filter name).
  options?: Record<string, string[]>;
  // AB#ST-013, FR-GRID-03: the page of recipients shown, with its paging controls. Without it every recipient is shown.
  paging?: GridPaging;
  // AB#FIX-05, criterion 3: the page the links of this view go to (the Contacts By Recipient page, or Recipient Detail's default).
  path?: string;
  // AB#PAM-10, criterion 9: the keyword search of the grid (q), already applied to `recipients` by the server.
  keyword?: string;
  // AB#PAM-10, criterion 7: the keyword of the Assignments panel search (aq), already applied to `assignmentsByFain` by the server.
  assignmentKeyword?: string;
}

// AB#PAM-10, criterion 9 (FR-GRID-01): keyword match over a recipient, its FAIN values and its contact names (case-insensitive;
// an empty keyword matches every recipient).
export function recipientMatchesKeyword(r: RecipientRow, keyword: string): boolean {
  const needle = keyword.trim().toLowerCase();
  if (needle === '') return true;
  const names = [r.name, ...r.grants.map((g) => g.fain)];
  for (const role of GRANT_ROLES) names.push(...r.people[role]);
  return names.some((v) => (v ?? '').toLowerCase().includes(needle));
}

// AB#PAM-10, criterion 11: the name shown for a recipient. A recipient with no name shows "[No Recipient Name] for UEI {UEI}".
export function recipientDisplayName(r: { name: string; uei?: string }): string {
  return r.name.trim() === '' ? `[No Recipient Name] for UEI ${r.uei ?? ''}`.trimEnd() : r.name;
}

// AB#PAM-10, criterion 11: the UEI of a recipient row (empty when the row carries none).
export function recipientUei(r: { uei?: string }): string {
  return r.uei ?? '';
}

// AB#PAM-10, round 4 (criteria 5 and 11, correctness): the key that selects a recipient row (recipient_open= and expand=). A named
// recipient is keyed by its name; a nameless recipient by its UEI, so its row always has a non-empty key.
export const NAMELESS_RECIPIENT_KEY_PREFIX = 'UEI:';
export function recipientSelectionKey(r: { name: string; uei?: string }): string {
  return r.name.trim() !== '' ? r.name : `${NAMELESS_RECIPIENT_KEY_PREFIX}${recipientUei(r)}`;
}

// AB#FIX-05, criterion 3 (FR-CON-02): the Contacts By Recipient page. Its rows open the Assignments panel of the recipient.
export const CONTACTS_BY_RECIPIENT_PATH = '/contacts-by-recipient';
// AB#PAM-10, criterion 7: the Excel export of the open recipient's Assignments panel (the rows the panel shows).
export const CONTACTS_BY_RECIPIENT_EXPORT_PATH = '/contacts-by-recipient/export';

// AB#ST-006, criteria 1-3 (00-shared.md, Filter bar): the filter rows wrap; the icon buttons sit at the end of the first row.
const FILTER_ROW_STYLE = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 6 } as const;
// AB#PAM-14, U-09.2 G-CON-11 (AC5, AC6): the Contacts By Recipient bar rows are grids of equal cells (the columns are set per row).
const CONTACTS_BAR_STYLE = { display: 'grid', gap: 6, marginBottom: 6, alignItems: 'start', minWidth: 0 } as const;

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

// AB#PAM-11, criterion 6 (AC6): the Contacts By Recipient filters, in the story's order (the keyword search comes first, on the page).
const CONTACTS_BY_RECIPIENT_FILTER_FIELDS: { name: keyof RecipientFilters; label: string }[] = [
  { name: 'recipient', label: 'Recipient' },
  { name: 'region', label: 'Region' },
  { name: 'grantProgram', label: 'Grant Program' },
  { name: 'programOffice', label: 'Program Office' },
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

// Key of one contact in one role: the same name in another role is another entry.
const contactKey = (role: string, name: string): string => `${role}\u0000${name}`;

// AB#ST-003, criterion 1 / AB#ST-030, criterion 1: the email and phone of a contact.
interface ContactInfo {
  email: string;
  phone: string;
}

// AB#ST-003, criterion 1 / AB#ST-030, criterion 1: the email and phone of each contact (by role and name) on the given
// grants. The first assignment in stored order is used; a missing value is ''.
function contactEmailMap(grants: { id: number }[], assignmentsByGrant: Map<number, Assignment[]>): Map<string, ContactInfo> {
  const emails = new Map<string, ContactInfo>();
  for (const g of grants) {
    for (const a of assignmentsByGrant.get(g.id) ?? []) {
      const key = contactKey(a.role, a.name);
      if (!emails.has(key)) emails.set(key, { email: a.email, phone: a.phone });
    }
  }
  return emails;
}

// AB#PAM-10, criterion 6: a contact name is plain text (only FAIN and recipient name are links on this page).
// AB#ST-030, criterion 1: the contact's email and phone are shown after the name (an en dash when not recorded).
function ContactNameText({ name, role, emails }: { name: string; role: string; emails: Map<string, ContactInfo> }) {
  const info = emails.get(contactKey(role, name));
  return <>{`${name} (${orEmptyDash(info?.email ?? '')}, ${orEmptyDash(info?.phone ?? '')})`}</>;
}

// Comma-separated list of contact names.
function NameList({ names, role, emails }: { names: string[]; role: string; emails: Map<string, ContactInfo> }) {
  return (
    <>
      {names.map((n, i) => (
        <span key={`${i}-${n}`}>
          {i > 0 ? ', ' : ''}
          <ContactNameText name={n} role={role} emails={emails} />
        </span>
      ))}
    </>
  );
}

// ST-003 AC3: comma-separated alphabetical names; extra names behind "show more".
function Names({ names, role, emails }: { names: string[]; role: string; emails: Map<string, ContactInfo> }) {
  // AB#ST-008, criterion 1: no contact in this role shows an en dash.
  if (names.length === 0) return <>{EMPTY_VALUE}</>;
  if (names.length <= 1) return <NameList names={names} role={role} emails={emails} />;
  return (
    <>
      <NameList names={names.slice(0, 1)} role={role} emails={emails} />,{' '}
      <details>
        <summary>show more</summary>
        <NameList names={names.slice(1)} role={role} emails={emails} />
      </details>
    </>
  );
}

// AB#PAM-10, criterion 7: the Assignments panel's keyword match (name, role, phone or email).
export function matchesAssignmentKeyword(a: Assignment, needle: string): boolean {
  return [a.name, assignmentRoleLabel(a.role), a.phone, a.email].some((v) => (v ?? '').toLowerCase().includes(needle));
}

// ST-003 AC1-AC5: By Recipient view with expandable grant lines and Assignments panel.
export function ContactsByRecipient({
  recipients = [],
  filters = {},
  expanded = [],
  selected,
  assignmentsByFain = [],
  assignmentsByGrant = new Map<number, Assignment[]>(),
  options = {},
  paging,
  metrics,
  path = '/recipients',
  keyword = '',
  assignmentKeyword = '',
}: ContactsByRecipientProps) {
  // AB#ST-013, FR-GRID-03: one page of the recipients (all of them without paging); links keep the page.
  const shownRecipients = paging ? recipients.slice(paging.win.start, paging.win.end) : recipients;
  // AB#PAM-10, criterion 9: the keyword travels with every link of the grid (paging, panel, refresh).
  const base: Record<string, string> = { ...pageParams(paging), ...(keyword === '' ? {} : { q: keyword }) };
  // AB#ST-003, criterion 1: grant ids of the selected recipient, so each FAIN in its Assignments panel opens Grant Detail.
  const grantIdByFain = new Map<string, number>();
  for (const g of recipients.find((r) => recipientSelectionKey(r) === selected)?.grants ?? []) grantIdByFain.set(g.fain, g.id);

  // AB#PAM-10, criterion 7: the panel's groups, filtered by the panel's own keyword search and sorted by FAIN.
  const aqNeedle = assignmentKeyword.trim().toLowerCase();
  const panelGroups = [...assignmentsByFain]
    .sort((x, y) => x.fain.localeCompare(y.fain))
    .map((grp) => ({
      fain: grp.fain,
      assignments: aqNeedle === '' ? grp.assignments : grp.assignments.filter((a) => matchesAssignmentKeyword(a, aqNeedle)),
    }));
  // The panel's own Refresh and Close links keep the grid's parameters and the panel's keyword.
  const panelBase: Record<string, string> = assignmentKeyword === '' ? base : { ...base, aq: assignmentKeyword };
  const panelHref = `${path}${queryFor(filters, expanded, selected, panelBase)}`;
  // The panel's export keeps the panel's keyword search and the open recipient only.
  const panelExportBase: Record<string, string> = assignmentKeyword === '' ? {} : { aq: assignmentKeyword };
  const panelHiddenParams = Array.from(new URLSearchParams(panelHref.split('?')[1] ?? '').entries()).filter(([k]) => k !== 'aq');
  // AB#PAM-14, U-09.2 G-CON-11 (AC5, AC6): the Contacts By Recipient bar is shown on the Contacts By Recipient page only.
  const isContactsPath = path === CONTACTS_BY_RECIPIENT_PATH;
  // AB#PAM-14, U-09.2 G-CON-11 / G-CON-12: the Contacts filter boxes (RECIPIENT, REGION, GRANT PROGRAM, PROGRAM OFFICE).
  const contactsBoxes = CONTACTS_BY_RECIPIENT_FILTER_FIELDS.map((f) => (
    <MultiFilterSelect
      key={f.name}
      name={f.name}
      label={f.label}
      selected={filterValues(filters[f.name])}
      options={options[f.name] ?? []}
    />
  ));
  // The icon buttons at the end of the filter bar; Refresh reloads the grid with its current filters and keyword.
  const recipientIcons = (
    <FilterIconButtons idPrefix="recipients" refreshHref={`${path}${queryFor(filters, expanded, selected, base)}`} />
  );

  // The list of recipients: metric tiles, filters, grid and paging.
  const listBlock = (
    <>
      {/* AB#ST-023, criteria 1-2 (FR-REC-01): metric tiles and charts, above the grid. */}
      {metrics && <RecipientMetricsPanel metrics={metrics} />}
      <h2 className="list-title">Contacts List by Recipients</h2>
      <form method="get" action={path} aria-label="Filters">
        {/* AB#ST-006, criteria 1-3 (FR-UI-02, 00-shared.md Filter bar): the filter boxes, and at the end of the first row the
            Export, Saved filters and Refresh icon buttons. */}
        {isContactsPath ? (
          // AB#PAM-14, U-09.2 G-CON-11 (AC5, AC6), G-CON-12 (AC8): one row (search, RECIPIENT, REGION, GRANT PROGRAM, PROGRAM OFFICE,
          // icons). With the Assignments panel open: row one is the search, RECIPIENT, REGION and the icons; row two is GRANT
          // PROGRAM and PROGRAM OFFICE. The filters apply on choice, so the bar has no Apply Filters or Clear Filters link.
          selected !== undefined ? (
            <>
              <div className="pam-filter-grid" style={{ ...CONTACTS_BAR_STYLE, gridTemplateColumns: 'repeat(3, minmax(0, 1fr)) auto' }}>
                <div><FilterSearchBox id="recipients-q" name="q" value={keyword} /></div>
                {contactsBoxes[0]}
                {contactsBoxes[1]}
                <div>{recipientIcons}</div>
              </div>
              <div className="pam-filter-grid" style={{ ...CONTACTS_BAR_STYLE, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                {contactsBoxes[2]}
                {contactsBoxes[3]}
              </div>
            </>
          ) : (
            <div className="pam-filter-grid" style={{ ...CONTACTS_BAR_STYLE, gridTemplateColumns: 'repeat(5, minmax(0, 1fr)) auto' }}>
              <div><FilterSearchBox id="recipients-q" name="q" value={keyword} /></div>
              {contactsBoxes}
              <div>{recipientIcons}</div>
            </div>
          )
        ) : (
          <>
            <div style={FILTER_ROW_STYLE}>
              {/* AB#PAM-10, criterion 9 (FR-GRID-01): the keyword search of the grid. */}
              <FilterSearchBox id="recipients-q" name="q" value={keyword} />
              {FILTER_FIELDS.map((f) => (
                <MultiFilterSelect
                  key={f.name}
                  name={f.name}
                  label={f.label}
                  selected={filterValues(filters[f.name])}
                  options={options[f.name] ?? []}
                />
              ))}
              {recipientIcons}
            </div>
            {/* AB#FIX-10, criterion 3: the button label is "Apply Filters" (00-shared.md Filter bar). */}
            <button type="submit">Apply Filters</button>{' '}
            {/* AB#ST-012, criterion 4: Clear Filters returns to the page without filters. */}
            <a id="recipients-clear" href="/recipients">Clear Filters</a>
          </>
        )}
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
          // AB#PAM-10, round 4 (criterion 5): the row's stable key (its name, or its UEI when nameless) selects and expands it.
          const key = recipientSelectionKey(r);
          const isOpen = expanded.includes(key);
          const nextExpanded = isOpen ? expanded.filter((e) => e !== key) : [...expanded, key];
          const emails = contactEmailMap(r.grants, assignmentsByGrant);
          // AB#PAM-10, criterion 5 / FR-CON-02: on the Contacts By Recipient page the clicked row opens the recipient's
          // Assignments panel (grouped by FAIN, ?recipient_open=). Only the FAIN and the recipient name are links.
          const openHref = path === CONTACTS_BY_RECIPIENT_PATH ? `${path}${queryFor(filters, expanded, key, base)}` : undefined;
          const displayName = recipientDisplayName({ name: r.name, uei: recipientUei(r) });
          return (
            <tbody key={key}>
              {/* AB#ST-012, criterion 1 (00-shared.md Side panel): the row carries the panel link, so Enter or Space opens the panel. */}
              <tr aria-selected={selected === key} data-open-panel={openHref === undefined ? undefined : 'true'} data-open-href={openHref}>
                <th scope="row">
                  <a
                    href={`${path}${queryFor(filters, nextExpanded, selected, base)}`}
                    aria-expanded={isOpen}
                    aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${displayName}`}
                  >
                    {isOpen ? '[-]' : '[+]'}
                  </a>{' '}
                  {/* AB#ST-003, criterion 6 / FR-GEN-03: the recipient name opens Recipient Detail. AB#PAM-10, criterion 11: a
                      recipient with no name shows the UEI label as text. */}
                  {r.name.trim() === '' ? displayName : <a href={recipientDetailHref(r.name)}>{displayName}</a>}
                </th>
                <td>{r.activeGrants}</td>
                {GRANT_ROLES.map((role) => (
                  <td key={role}>
                    <Names names={r.people[role]} role={role} emails={emails} />
                  </td>
                ))}
              </tr>
              {isOpen &&
                r.grants.map((g) => {
                  const grantEmails = contactEmailMap([g], assignmentsByGrant);
                  return (
                    <tr key={g.id}>
                      <th scope="row"><a href={grantDetailHref(g.id)}>{g.fain}</a></th>
                      <td></td>
                      {GRANT_ROLES.map((role) => (
                        <td key={role}>
                          {/* AB#ST-008, criterion 1: no contact in this role shows an en dash. */}
                          {g.people[role].length === 0 ? (
                            EMPTY_VALUE
                          ) : (
                            <NameList names={g.people[role]} role={role} emails={grantEmails} />
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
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
  const assignmentsPanel = selected !== undefined ? (
    <aside role="dialog" aria-labelledby="assignments-title" id="assignments-panel">
      <CloseIconLink href={`${path}${queryFor(filters, expanded, undefined, base)}`} />
      {/* AB#ST-022, AC1 (10-13 spec): the panel is titled "Assignments". */}
      <h2 id="assignments-title">Assignments</h2>
      {isContactEditEnabled() && (
        <a href={`/recipient-contacts/new?recipient=${encodeURIComponent(selected)}`}>Add Recipient Contact</a>
      )}{' '}
      <a href={`/send-email?recipient=${encodeURIComponent(selected)}`}>Send Email</a>{' '}
      {/* AB#PAM-14, U-09.4 G-CON-25 (AC1): one toolbar row: the search and SEARCH, then the Export, Saved filters and Refresh icons.
          AB#PAM-10, criterion 7: the panel's own export, keyword search and refresh. */}
      <form method="get" action={path} aria-label="Search assignments" style={ASSIGNMENTS_TOOLBAR_STYLE}>
        {panelHiddenParams.map(([k, v], i) => (
          <input key={`${i}-${k}`} type="hidden" name={k} value={v} />
        ))}
        <FilterSearchBox id="assignments-q" name="aq" value={assignmentKeyword} />
        <FilterIconButtons
          idPrefix="assignments"
          exportHref={`${CONTACTS_BY_RECIPIENT_EXPORT_PATH}${queryFor({}, [], selected, panelExportBase)}`}
          exportLabel="Export assignments"
          savedFiltersHref="/saved-filters"
          refreshHref={panelHref}
        />
      </form>
      {/* AB#ST-022, AC1 (10-13 spec, From BY RECIPIENT): the columns are FAIN, Name, Phone, Email, Role; default sort FAIN ascending. */}
      <table>
        <thead>
          <tr>
            {/* AB#PAM-14, U-09.4 G-CON-29 (AC4): the FAIN column is sorted ascending, so its header shows an up arrow. */}
            <th scope="col">FAIN &#x2191;</th>
            <th scope="col">Name</th>
            <th scope="col">Phone</th>
            <th scope="col">Email</th>
            <th scope="col">Role</th>
            {/* AB#PAM-10, criterion 7: the start and end dates of each assignment. */}
            <th scope="col">Start Date</th>
            <th scope="col">End Date</th>
          </tr>
        </thead>
        <tbody>
          {panelGroups.flatMap((grp) => grp.assignments.map((a, i) => (
            <tr key={`${grp.fain}-${i}`}>
              <td>{grantIdByFain.has(grp.fain) ? <a href={grantDetailHref(grantIdByFain.get(grp.fain) ?? 0)}>{grp.fain}</a> : orEmptyDash(grp.fain)}</td>
              {/* AB#PAM-14, U-09.4 G-CON-27 / G-CON-28: the Name links to Contact Detail; the Email is a mailto link. */}
              <td>
                {a.name.trim() === '' ? EMPTY_VALUE : (
                  <ContactLink name={a.name} email={a.email ?? ''} role={a.role} style={ASSIGNMENT_NAME_LINK_STYLE} />
                )}
              </td>
              <td>{orEmptyDash(a.phone)}</td>
              <td>
                {(a.email ?? '').trim() === '' ? EMPTY_VALUE : <EmailLink address={a.email} style={ASSIGNMENT_EMAIL_LINK_STYLE} />}
              </td>
              <td>{orEmptyDash(assignmentRoleLabel(a.role))}</td>
              <td>{formatStoredDate(a.startDate) || EMPTY_VALUE}</td>
              <td>{formatStoredDate(a.endDate) || EMPTY_VALUE}</td>
            </tr>
          )))}
        </tbody>
      </table>
      {panelGroups.every((grp) => grp.assignments.length === 0) && <NoItemsMessage />}
      {/* 10-13 spec: the item count sits bottom right. */}
      {panelGroups.some((grp) => grp.assignments.length > 0) && (
        // AB#PAM-12, AC3: the grid-count class stops the shared grid script (layout.ts) from printing a second count.
        <p className="grid-count" style={ITEM_COUNT_STYLE}>
          <strong>{panelGroups.reduce((n, grp) => n + grp.assignments.length, 0)}</strong> items
        </p>
      )}
    </aside>
  ) : null;

  return (
    <main className="recipients-page">
      {/* AB#PAM-10, criterion 8: the page title on the left, the action buttons at the top right. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem' }}>
        <h1 style={{ margin: 0 }}>Contacts</h1>
        <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
          {/* AB#PAM-14, U-01 G-CON-06 (AC10): the outlined button with the tooltip; shown only when the contact-edit switch is on. */}
          {isContactEditEnabled() && (
            <a href="/recipient-contacts/new" className="btn-outline" title="Add Recipient Contact">
              ADD RECIPIENT CONTACT
            </a>
          )}
        </div>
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
