import { GRANT_ROLES, filterValues } from './contactStore';
import { isContactEditEnabled } from './featureFlags';
import { EmailLink } from './EmailLink';
import { ContactLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import { CloseIconLink, ContactsViewTabs, ITEM_COUNT_STYLE, MultiFilterSelect } from './ContactsByGrant';
import { FilterIconButtons } from './gridControls';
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
  // AB#ST-003, criterion 1: the assignments of each grant (by grant id), so each contact name carries its own email.
  assignmentsByGrant?: Map<number, Assignment[]>;
  // AB#ST-012, FR-GRID-02: the choices of each filter (by filter name).
  options?: Record<string, string[]>;
  // AB#ST-013, FR-GRID-03: the page of recipients shown, with its paging controls. Without it every recipient is shown.
  paging?: GridPaging;
  // AB#FIX-05, criterion 3: the page the links of this view go to (the Contacts By Recipient page, or Recipient Detail's default).
  path?: string;
}

// AB#FIX-05, criterion 3 (FR-CON-02): the Contacts By Recipient page. Its rows open the Assignments panel of the recipient.
export const CONTACTS_BY_RECIPIENT_PATH = '/contacts-by-recipient';

// AB#ST-006, criteria 1-3 (00-shared.md, Filter bar): the filter rows wrap; the icon buttons sit at the end of the first row.
const FILTER_ROW_STYLE = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 6 } as const;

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

// Key of one contact in one role: the same name in another role is another entry.
const contactKey = (role: string, name: string): string => `${role}\u0000${name}`;

// AB#FIX-05, criterion 3: the non-link text of a row on the Contacts By Recipient page is a link to the row's Assignments panel
// (not a tab stop, as on the grants grid); the contact names keep their own links.
const ROW_LINK_STYLE = { color: 'inherit', textDecoration: 'none' } as const;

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

// AB#ST-003, criterion 1: every contact name opens its Contact Detail, identified by name and email (empty when none).
// AB#ST-030, criterion 1: the contact's email and phone are shown after the name (an en dash when not recorded).
// openHref (AB#FIX-05, criterion 3): when given, the text after the name links to it.
function ContactNameLink({ name, role, emails, openHref }: { name: string; role: string; emails: Map<string, ContactInfo>; openHref?: string }) {
  const info = emails.get(contactKey(role, name));
  const detail = ` (${orEmptyDash(info?.email ?? '')}, ${orEmptyDash(info?.phone ?? '')})`;
  return (
    <>
      <ContactLink name={name} email={info?.email ?? ''} role={role} />
      {openHref === undefined ? detail : <a href={openHref} tabIndex={-1} style={ROW_LINK_STYLE}>{detail}</a>}
    </>
  );
}

// Comma-separated list of contact name links.
function NameList({ names, role, emails, openHref }: { names: string[]; role: string; emails: Map<string, ContactInfo>; openHref?: string }) {
  return (
    <>
      {names.map((n, i) => (
        <span key={`${i}-${n}`}>
          {i > 0 ? ', ' : ''}
          <ContactNameLink name={n} role={role} emails={emails} openHref={openHref} />
        </span>
      ))}
    </>
  );
}

// ST-003 AC3: comma-separated alphabetical names; extra names behind "show more".
function Names({ names, role, emails, openHref }: { names: string[]; role: string; emails: Map<string, ContactInfo>; openHref?: string }) {
  // AB#ST-008, criterion 1: no contact in this role shows an en dash.
  if (names.length === 0) {
    return openHref === undefined ? <>{EMPTY_VALUE}</> : <a href={openHref} tabIndex={-1} style={ROW_LINK_STYLE}>{EMPTY_VALUE}</a>;
  }
  if (names.length <= 1) return <NameList names={names} role={role} emails={emails} openHref={openHref} />;
  return (
    <>
      <NameList names={names.slice(0, 1)} role={role} emails={emails} openHref={openHref} />,{' '}
      <details>
        <summary>show more</summary>
        <NameList names={names.slice(1)} role={role} emails={emails} openHref={openHref} />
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
  assignmentsByGrant = new Map<number, Assignment[]>(),
  options = {},
  paging,
  metrics,
  path = '/recipients',
}: ContactsByRecipientProps) {
  // AB#ST-013, FR-GRID-03: one page of the recipients (all of them without paging); links keep the page.
  const shownRecipients = paging ? recipients.slice(paging.win.start, paging.win.end) : recipients;
  const base = pageParams(paging);
  // AB#ST-003, criterion 1: grant ids of the selected recipient, so each FAIN in its Assignments panel opens Grant Detail.
  const grantIdByFain = new Map<string, number>();
  for (const g of recipients.find((r) => r.name === selected)?.grants ?? []) grantIdByFain.set(g.fain, g.id);

  // The list of recipients: metric tiles, filters, grid and paging.
  const listBlock = (
    <>
      {/* AB#ST-023, criteria 1-2 (FR-REC-01): metric tiles and charts, above the grid. */}
      {metrics && <RecipientMetricsPanel metrics={metrics} />}
      <h2 className="list-title">Contacts List by Recipients</h2>
      <form method="get" action={path} aria-label="Filters">
        {/* AB#ST-006, criteria 1-3 (FR-UI-02, 00-shared.md Filter bar): the filter boxes, and at the end of the first row the
            Export, Saved filters and Refresh icon buttons. */}
        <div style={FILTER_ROW_STYLE}>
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
          const nextExpanded = isOpen ? expanded.filter((e) => e !== r.name) : [...expanded, r.name];
          const emails = contactEmailMap(r.grants, assignmentsByGrant);
          // AB#FIX-05, criterion 3 (FR-CON-02): on the Contacts By Recipient page the row opens the recipient's Assignments panel,
          // grouped by FAIN (?recipient_open=). The recipient name, the [+] control and each contact name keep their own links.
          const openHref = path === CONTACTS_BY_RECIPIENT_PATH ? `${path}${queryFor(filters, expanded, r.name, base)}` : undefined;
          return (
            <tbody key={r.name}>
              {/* AB#ST-012, criterion 1 (00-shared.md Side panel): the row carries the panel link, so Enter or Space opens the panel. */}
              <tr aria-selected={selected === r.name} data-open-panel={openHref === undefined ? undefined : 'true'} data-open-href={openHref}>
                <th scope="row">
                  <a
                    href={`${path}${queryFor(filters, nextExpanded, selected, base)}`}
                    aria-expanded={isOpen}
                    aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${r.name}`}
                  >
                    {isOpen ? '[-]' : '[+]'}
                  </a>{' '}
                  {/* AB#ST-003, criterion 6 / FR-GEN-03: the recipient name opens Recipient Detail. */}
                  <a href={recipientDetailHref(r.name)}>{r.name}</a>
                </th>
                <td>
                  {openHref === undefined ? (
                    r.activeGrants
                  ) : (
                    <a
                      href={openHref}
                      aria-label={`Open assignments of ${r.name}, ${r.activeGrants} active grants`}
                    >
                      {r.activeGrants}
                    </a>
                  )}
                </td>
                {GRANT_ROLES.map((role) => (
                  <td key={role}>
                    <Names names={r.people[role]} role={role} emails={emails} openHref={openHref} />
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
      <a href={`/send-email?recipient=${encodeURIComponent(selected)}`}>Send Email</a>
      {/* AB#ST-022, AC1 (10-13 spec, From BY RECIPIENT): the columns are FAIN, Name, Phone, Email, Role; default sort FAIN ascending. */}
      <table>
        <thead>
          <tr>
            <th scope="col">FAIN</th>
            <th scope="col">Name</th>
            <th scope="col">Phone</th>
            <th scope="col">Email</th>
            <th scope="col">Role</th>
          </tr>
        </thead>
        <tbody>
          {[...assignmentsByFain]
            .sort((x, y) => x.fain.localeCompare(y.fain))
            .flatMap((grp) => grp.assignments.map((a, i) => (
              <tr key={`${grp.fain}-${i}`}>
                <td>{grantIdByFain.has(grp.fain) ? <a href={grantDetailHref(grantIdByFain.get(grp.fain) ?? 0)}>{grp.fain}</a> : orEmptyDash(grp.fain)}</td>
                <td>{a.name.trim() === '' ? EMPTY_VALUE : <ContactLink name={a.name} email={a.email} role={a.role} />}</td>
                <td>{orEmptyDash(a.phone)}</td>
                <td>{a.email.trim() === '' ? EMPTY_VALUE : <EmailLink address={a.email} />}</td>
                <td>{orEmptyDash(a.role)}</td>
              </tr>
            )))}
        </tbody>
      </table>
      {assignmentsByFain.every((grp) => grp.assignments.length === 0) && <NoItemsMessage />}
      {/* 10-13 spec: the item count sits bottom right. */}
      {assignmentsByFain.some((grp) => grp.assignments.length > 0) && (
        <p style={ITEM_COUNT_STYLE}>
          <strong>{assignmentsByFain.reduce((n, grp) => n + grp.assignments.length, 0)}</strong> items
        </p>
      )}
    </aside>
  ) : null;

  return (
    <main className="recipients-page">
      <h1>Contacts</h1>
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
