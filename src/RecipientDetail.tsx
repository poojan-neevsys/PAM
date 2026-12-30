import type { ReactNode } from 'react';
import type { GrantActivityEntry, GrantRow, RecipientContactSummary } from './contactStore';
import { GRANT_STATUS_OPTIONS } from './contactStore';
import { RecipientDetailTabs } from './GrantHistory';
import type { RecipientDetailTab } from './GrantHistory';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { formatDisplayDate, htmlToPlainText } from './displayFormat';
import { storedDateKey } from './dataFreshness';
import { GridFilterSelect } from './gridControls';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import { daysFromExpiration } from './recipientGrid';
import { isContactEditEnabled } from './featureFlags';
import { AlertCards } from './PaymentRequestDetail';
import { AlertBadges, gridAlertStyle } from './PaymentRequestsQueue';
import { activityDetail, formatRailTime } from './GrantDetailRightRail';
import { NoteActions, NoteDeleteConfirm, NoteEditForm, canDeleteNote, canEditNote, canFollowUpNote } from './NoteActions';
import type { NoteActionNote, NoteActionUser } from './NoteActions';

// AB#PAM-10, criteria 2-3 (FR-REC-03): the summary card values of one recipient, read from its grants' records.
export interface RecipientSummary {
  name: string;
  uei: string;
  recipientState: string;
  businessType: string;
  ein: string;
  // AB#PAM-15, G-RDP-06 (AC1): Active Grants, Closed Grants (BR-GEN-11) and Last Modified (the latest grant record update, stored).
  activeGrants: number;
  closedGrants: number;
  lastModified: string;
  ueiRegistrationStatus: string;
  ueiExpirationDate: string;
}

// AB#PAM-10, criterion 4 (FR-REC-04): the two contact grids of the Contacts tab.
export interface RecipientContacts {
  recipientContacts: RecipientContactSummary[];
  grantorContacts: RecipientContactSummary[];
}

// The page frame of Recipient Detail: the heading and the three tabs, then the tab's content.
export function RecipientDetailFrame({
  name,
  uei,
  active,
  children,
}: {
  name: string;
  uei?: string;
  active: RecipientDetailTab;
  children?: ReactNode;
}) {
  return (
    <main className="recipients-page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
        {/* AB#PAM-24, R-80 criterion 1: the title is the recipient name only. */}
        <h1>{name}</h1>
        {/* AB#PAM-15, G-RDP-01 (AC1, FR-REC-03): the SEND EMAIL button at the top right opens Send Email for this recipient (/email?recipient=). */}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <form method="get" action="/email">
            <input type="hidden" name="recipient" value={name} />
            <button type="submit">SEND EMAIL</button>
          </form>
          {/* AB#R-81, criterion 3: ADD PAM NOTE opens the note pop-up on the same page (any tab). */}
          <a href={`${recipientDetailHref(name, uei)}&addNote=1`} className="btn-outline" role="button">ADD PAM NOTE</a>
        </div>
      </div>
      <RecipientDetailTabs name={name} uei={uei} active={active} />
      {children}
    </main>
  );
}

// AB#PAM-15, G-RDP-05 (AC4, FR-REC-03): the Recent Activity card lists this many of the latest recipient events, newest first.
export const RECIPIENT_RECENT_ACTIVITY_LIMIT = 5;

export interface RecipientInformationProps {
  summary: RecipientSummary;
  // Today (yyyy-mm-dd), for Days from Expiration.
  today: string;
  // One page of the related grants, after the Status and Alert filters.
  grants: GrantRow[];
  // Total related grants after the filters, and the paging of the grid.
  total: number;
  paging: GridPaging;
  // The active alert names of each shown grant, by grant id.
  alertsByGrant: Map<number, string[]>;
  statusFilter: string[];
  alertFilter: string[];
  // AB#PAM-24, R-80 criterion 4: the Search text of the related grants, and the FAIN sort direction (criterion 3).
  search: string;
  sort: 'asc' | 'desc';
  // The Alert choices (the alerts of this recipient's grants).
  alertOptions: string[];
  // AB#PAM-15, G-RDP-03 / G-RDP-05: the active alerts of the recipient (Recipient Alerts card), and its latest events, newest first
  // (Recent Activity card).
  railAlerts: string[];
  recentActivity: GrantActivityEntry[];
  // The recipient's name (and UEI, when the link gives one), kept in the filter form and the Clear link.
  hiddenFields: Record<string, string>;
  path: string;
}

// AB#PAM-15, G-RDP-07 (AC1): the names of one role on a grant ("" when none), joined for the grid cell.
function peopleOfRole(g: GrantRow, role: string): string {
  return ((g.people as Record<string, string[] | undefined>)[role] ?? []).join(', ');
}

// AB#PAM-10, criterion 3 (FR-REC-03): the Recipient Information tab. The summary card, the UEI status, and the related grants with
// their Status and Alert filters (the same multi-select filters as the other grids).
export function RecipientInformation({
  summary,
  today,
  grants,
  total,
  paging,
  alertsByGrant,
  statusFilter,
  alertFilter,
  search,
  sort,
  alertOptions,
  railAlerts,
  recentActivity,
  hiddenFields,
  path,
}: RecipientInformationProps) {
  const days = daysFromExpiration(summary.ueiExpirationDate, today);
  // AB#PAM-24, R-80 criterion 4: the recipient's UEI alert (its colour is used for the days box).
  const ueiAlert = railAlerts.find((a) => a.startsWith('UEI')) ?? null;
  const alertChoices = [...new Set([...alertOptions, ...alertFilter])].map((v) => ({ value: v, label: v }));
  // AB#PAM-24, R-80 criterion 4: the stored "Reopened" status is shown as "Re-opened".
  const statusChoices = GRANT_STATUS_OPTIONS.map((v) => ({ value: v, label: v === 'Reopened' ? 'Re-opened' : v }));
  return (
    // AB#PAM-15, G-RDP-02 (AC2, FR-REC-03): two columns, the main cards about 73% and the right rail about 26%.
    <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start' }}>
    <div style={{ flex: '73 1 0', minWidth: 0 }}>
      <section aria-labelledby="recipient-summary-title" className="card">
        <h2 id="recipient-summary-title">Recipient Summary</h2>
        {/* AB#PAM-15, G-RDP-06 (AC1, FR-REC-03): the Recipient Summary fields; dates as M/D/YYYY (NFR-USE-05). */}
        <dl>
          <dt>Recipient</dt>
          <dd>{orEmptyDash(summary.name)}</dd>
          <dt>UEI</dt>
          <dd>{orEmptyDash(summary.uei)}</dd>
          <dt>State</dt>
          <dd>{orEmptyDash(summary.recipientState)}</dd>
          <dt>Business Type</dt>
          <dd>{orEmptyDash(summary.businessType)}</dd>
          <dt>Active Grants</dt>
          <dd>{summary.activeGrants}</dd>
          <dt>Closed Grants</dt>
          <dd>{summary.closedGrants}</dd>
          <dt>EIN</dt>
          <dd>{orEmptyDash(summary.ein)}</dd>
          <dt>Last Modified</dt>
          <dd>{formatDisplayDate(summary.lastModified)}</dd>
        </dl>
      </section>
      <section aria-labelledby="related-grants-title">
        <h2 id="related-grants-title">Related Grants</h2>
        <form
          id="recipient-grants-form"
          method="get"
          action={path}
          aria-label="Related grants filters"
          /* AB#PAM-24, R-80 rules: a pick in any filter box submits the form at once (no Apply button). */
          onChange={(e) => {
            // The search box submits on Enter, not on every keystroke.
            if ((e.target as HTMLElement).id !== 'recipient-grants-search') e.currentTarget.requestSubmit();
          }}
        >
          {Object.entries(hiddenFields).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          {/* AB#PAM-24, R-80 criterion 4: filters are Search, STATUS, ALERT, then the saved filter and refresh icons. */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 6 }}>
            <label htmlFor="recipient-grants-search">Search</label>
            <input id="recipient-grants-search" type="search" name="q" defaultValue={search} placeholder="Search grants" />
            <GridFilterSelect multiple id="recipient-status" name="status" label="Status" selected={statusFilter} options={statusChoices} />
            <GridFilterSelect multiple id="recipient-alert" name="alert" label="Alert" selected={alertFilter} options={alertChoices} />
            {/* AB#PAM-24, R-80 criterion 4: saved filter and refresh icons (refresh re-runs the filters). */}
            <button type="button" aria-label="Saved filters" title="Saved filters" disabled>
              &#9733;
            </button>
            <button type="submit" aria-label="Refresh" title="Refresh">
              &#8635;
            </button>
          </div>
          <a id="recipient-grants-clear" href={`${path}?${new URLSearchParams(hiddenFields).toString()}`}>
            Clear Filters
          </a>
        </form>
        <table>
          <caption>{`Grants related to ${summary.name}`}</caption>
          <thead>
            <tr>
              {/* AB#PAM-24, R-80 criterion 3: the ten Related Grants columns in Appian order; FAIN sorts (criterion 3). */}
              <th scope="col" aria-sort={sort === 'desc' ? 'descending' : 'ascending'}>
                <button
                  type="submit"
                  form="recipient-grants-form"
                  name="sort"
                  value={sort === 'desc' ? 'asc' : 'desc'}
                  style={{ background: 'none', border: 0, padding: 0, font: 'inherit', fontWeight: 'bold', cursor: 'pointer' }}
                >
                  FAIN {sort === 'desc' ? '▼' : '▲'}
                </button>
              </th>
              <th scope="col">Alerts</th>
              <th scope="col">Grant Program</th>
              <th scope="col">Program Office</th>
              <th scope="col">Project Period</th>
              <th scope="col">Status</th>
              <th scope="col">GMS</th>
              <th scope="col">GMO</th>
              <th scope="col">PO</th>
              <th scope="col">PAO</th>
            </tr>
          </thead>
          <tbody>
            {grants.map((g) => (
              <tr key={g.id}>
                <th scope="row">
                  <ValueLink href={grantDetailHref(g.id)} value={g.fain} />
                </th>
                {/* AB#PAM-15, G-RDP-08 (AC2): one BR-ALR-02 tag per alert, each on its own line (AlertBadges, all alerts). */}
                {/* AB#PAM-24, R-80 criterion 4: the row shows this grant's own alerts and the recipient's UEI alert only. */}
                <td>
                  <AlertBadges alerts={[...new Set([...(alertsByGrant.get(g.id) ?? []), ...(ueiAlert ? [ueiAlert] : [])])]} all />
                </td>
                <td>{orEmptyDash(g.grantProgram)}</td>
                <td>{orEmptyDash(g.programOffice ?? '')}</td>
                {/* AB#PAM-24, R-80 criterion 3: Project Period shows start and end. */}
                <td>{`${orEmptyDash(formatDisplayDate(g.projectPeriodStart ?? ''))} – ${orEmptyDash(formatDisplayDate(g.projectPeriodEnd ?? ''))}`}</td>
                <td>{orEmptyDash(g.status ?? '')}</td>
                <td>{orEmptyDash(peopleOfRole(g, 'GMS'))}</td>
                <td>{orEmptyDash(peopleOfRole(g, 'GMO'))}</td>
                <td>{orEmptyDash(peopleOfRole(g, 'PO'))}</td>
                <td>{orEmptyDash(peopleOfRole(g, 'PAO'))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {grants.length === 0 && <NoItemsMessage />}
        <Pager idPrefix="recipient-grants" label="Related grants pages" total={total} {...paging} />
      </section>
    </div>
    {/* AB#PAM-15, G-RDP-02 (AC2): the right rail, beside the main cards. */}
    <aside aria-label="Recipient details right rail" id="recipient-right-rail" style={{ flex: '26 1 0', minWidth: 220, maxWidth: '100%' }}>
      {/* AB#PAM-15, G-RDP-03 (AC3, FR-REC-03): the alert cards in BR-ALR-03 colours and BR-ALR-01 order (AlertCards). */}
      <section aria-labelledby="recipient-alerts-title" id="recipient-alerts" className="card">
        <h2 id="recipient-alerts-title">Recipient Alerts</h2>
        {railAlerts.length === 0 ? <p>No active alerts.</p> : <AlertCards alerts={railAlerts} />}
      </section>
      <section aria-labelledby="uei-status-title" id="recipient-uei-status" className="card">
        <h2 id="uei-status-title">UEI Status</h2>
        {/* AB#PAM-15, G-RDP-04 (AC2, AC3, FR-REC-03): UEI, status, expiration date (M/D/YYYY) and days from the UEI expiration. */}
        {/* AB#PAM-24, R-80 criteria 3-4: UEI, UEI Status and Exp Date in three columns, then the days box in the colour of the UEI alert. */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          <div>
            <div>UEI</div>
            <div>{orEmptyDash(summary.uei)}</div>
          </div>
          <div>
            <div>UEI Status</div>
            <div>{orEmptyDash(summary.ueiRegistrationStatus)}</div>
          </div>
          <div>
            <div>Exp Date</div>
            <div>{formatDisplayDate(summary.ueiExpirationDate)}</div>
          </div>
        </div>
        {/* AB#PAM-24, R-80 criterion 4: the days box, coloured as the recipient's UEI alert (BR-ALR-02); grey when there is none. */}
        <div
          className="badge"
          style={{
            ...(ueiAlert ? gridAlertStyle(ueiAlert) : { background: '#E9E9E9', color: '#434343' }),
            display: 'block',
            padding: '6px 8px',
            marginTop: 8,
            borderRadius: 4,
          }}
        >
          {`Days from UEI Expiration: ${days === null ? EMPTY_VALUE : days}`}
        </div>
      </section>
      {/* AB#PAM-15, G-RDP-05 (AC4, FR-REC-03): the latest recipient events, newest first (the route sorts them). */}
      <section aria-labelledby="recipient-activity-title" id="recipient-activity" className="card">
        <h2 id="recipient-activity-title">Recent Activity</h2>
        {recentActivity.length === 0 ? (
          <p>No history events.</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {recentActivity.map((e, i) => (
              <li key={`${e.createdAt}-${i}`} style={{ background: '#f2f2f2', borderRadius: '4px', padding: '0.5rem 0.75rem', marginBottom: '0.5rem' }}>
                <strong>{e.user.trim() === '' ? 'System' : e.user}</strong>
                <div>{formatRailTime(e.createdAt)}</div>
                <div>{activityDetail(e) || e.eventType}</div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
    </div>
  );
}

// AB#PAM-14, U-16.2 (G-RDP-09, G-RDP-10): one column of a contact grid, its header and its cell text.
interface ContactColumn {
  header: string;
  cell: (r: RecipientContactSummary) => ReactNode;
  // The name is the row header (a th), as on the other grids.
  rowHeader?: boolean;
}

// AB#PAM-14, U-16.2 G-RDP-09 (FR-REC-04): Recipient Contacts columns.
const RECIPIENT_CONTACT_COLUMNS: ContactColumn[] = [
  { header: 'Name', cell: (r) => r.name, rowHeader: true },
  { header: 'Phone', cell: (r) => orEmptyDash(r.phone) },
  { header: 'Email', cell: (r) => orEmptyDash(r.email) },
  { header: 'Job Title', cell: (r) => orEmptyDash(r.jobTitle) },
  { header: 'Active Grants', cell: (r) => r.activeGrants },
  { header: 'Source', cell: (r) => orEmptyDash(r.source) },
];

// AB#PAM-14, U-16.2 G-RDP-10 (FR-REC-04): Grantor Contacts columns.
const GRANTOR_CONTACT_COLUMNS: ContactColumn[] = [
  { header: 'Name', cell: (r) => r.name, rowHeader: true },
  { header: 'Phone', cell: (r) => orEmptyDash(r.phone) },
  { header: 'Email', cell: (r) => orEmptyDash(r.email) },
  { header: 'Role', cell: (r) => orEmptyDash(r.roles.join(', ')) },
  { header: 'Active Grants', cell: (r) => r.activeGrants },
];

// One contact grid (recipient or grantor contacts), with the given columns and the active grant count.
function ContactGrid({
  id,
  caption,
  rows,
  columns,
  action,
}: {
  id: string;
  caption: string;
  rows: RecipientContactSummary[];
  columns: ContactColumn[];
  action?: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{caption}</h2>
      {action}
      {rows.length === 0 ? (
        <NoItemsMessage />
      ) : (
        <table>
          <caption>{caption}</caption>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.header} scope="col">{c.header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={`${i}-${r.email}-${r.name}`}>
                {columns.map((c) =>
                  c.rowHeader ? (
                    <th key={c.header} scope="row">{c.cell(r)}</th>
                  ) : (
                    <td key={c.header}>{c.cell(r)}</td>
                  )
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

// AB#PAM-10, criterion 4 (FR-REC-04): the Contacts tab, with separate recipient and grantor contact grids.
// AB#PAM-14, U-16.2 G-RDP-11 (FR-REC-04): "Add Recipient Contact" shows only when pam.feature.contactEdit is on (D-011; PERM-14).
export function RecipientContactsSection({ contacts }: { contacts: RecipientContacts }) {
  // The button opens the Add Recipient Contact wizard (route /recipient-contacts/new), with the recipients origin.
  const addButton = isContactEditEnabled() ? (
    <form method="get" action="/recipient-contacts/new" style={{ marginBottom: 6 }}>
      <input type="hidden" name="origin" value="recipients" />
      <button type="submit">Add Recipient Contact</button>
    </form>
  ) : null;
  return (
    <>
      <ContactGrid
        id="recipient-contacts"
        caption="Recipient Contacts"
        rows={contacts.recipientContacts}
        columns={RECIPIENT_CONTACT_COLUMNS}
        action={addButton}
      />
      <ContactGrid id="grantor-contacts" caption="Grantor Contacts" rows={contacts.grantorContacts} columns={GRANTOR_CONTACT_COLUMNS} />
    </>
  );
}

// AB#R-81, criterion 2: one PAM note of a recipient (recipient_note). Task fields are empty for a plain note.
export interface RecipientNoteRecord {
  id: number;
  tag: string;
  text: string;
  createdBy: string;
  createdAt: string;
  taskDueDate: string;
  taskStatus: string;
  // AB#R-82: the note a follow-up answers (null for a note of its own), and who and when a task was completed.
  parentId: number | null;
  completedBy: string;
  completedAt: string;
}

// AB#R-81, criterion 4: the Search text, the Filters (user, note tag, date range) of the Notes tab, and the order.
export interface RecipientNotesFilter {
  q: string;
  user: string;
  tag: string;
  startDate: string;
  endDate: string;
}

export interface RecipientNotesView {
  notes: RecipientNoteRecord[];
  filter: RecipientNotesFilter;
  newestFirst: boolean;
}

// The Notes tab filters of a request (?q=, ?user=, ?tag=, ?start=, ?end=).
export function recipientNotesFilterFrom(p: URLSearchParams): RecipientNotesFilter {
  const value = (k: string) => (p.get(k) ?? '').trim().slice(0, 100);
  return { q: value('q'), user: value('user'), tag: value('tag'), startDate: value('start'), endDate: value('end') };
}

// AB#R-81, criteria 2 and 4: the notes after the search and the filters, New To Old by default (order=oldest for Old To New).
// The dates are inclusive, by the day the note was written (yyyy-mm-dd).
export function recipientNotesView(all: RecipientNoteRecord[], p: URLSearchParams): RecipientNotesView {
  const filter = recipientNotesFilterFrom(p);
  const newestFirst = p.get('order') !== 'oldest';
  const q = filter.q.toLowerCase();
  const user = filter.user.toLowerCase();
  const tag = filter.tag.toLowerCase();
  const filtered = all.filter((n) => {
    const day = storedDateKey(n.createdAt);
    return (q === '' || n.text.toLowerCase().includes(q) || n.tag.toLowerCase().includes(q) || n.createdBy.toLowerCase().includes(q)) &&
      (user === '' || n.createdBy.toLowerCase().includes(user)) &&
      (tag === '' || n.tag.toLowerCase().includes(tag)) &&
      (filter.startDate === '' || day >= filter.startDate) &&
      (filter.endDate === '' || day <= filter.endDate);
  });
  return { notes: newestFirst ? filtered : [...filtered].reverse(), filter, newestFirst };
}

// The initials of a note's author (from the e-mail name part), in the circle of the note card.
function initialsOf(email: string): string {
  const local = (email.split('@')[0] ?? '').trim();
  const parts = local.split(/[._\-\s]+/).filter((s) => s !== '');
  const letters = parts.length >= 2 ? `${(parts[0] ?? '').charAt(0)}${(parts[1] ?? '').charAt(0)}` : local.slice(0, 2);
  return letters.toUpperCase() || '?';
}

// AB#R-81, criteria 1-4: the Notes tab. One full-width card "PAM Notes" with New To Old, Filters (user, tag, date range) and a
// Search box. Each note is a light grey card: tag, initials circle, "Name: date and time", the text, and for a task its due date and
// status (an open task past its due date is red). The filters are GET forms on the record page (tab=notes).
export function RecipientNotesSection({
  view,
  today,
  hiddenFields,
  path,
  user,
  noteUei,
  editNoteId,
  replyNoteId,
  deleteNoteId,
}: {
  view: RecipientNotesView;
  today: string;
  hiddenFields: Record<string, string>;
  path: string;
  // AB#R-82: the signed-in user (author and OGM Tech checks) and the UEI the note actions post with.
  user: NoteActionUser;
  noteUei: string;
  // AB#R-82: the note whose Edit, Follow Up or Delete step is open (from the link), if any.
  editNoteId?: number;
  replyNoteId?: number;
  deleteNoteId?: number;
}) {
  const { filter, notes, newestFirst } = view;
  const base: Record<string, string> = { ...hiddenFields, tab: 'notes' };
  // AB#R-82: the server checks name and UEI with each note action (the same keys as the page link).
  const actionFields: Record<string, string> = { ...hiddenFields, uei: noteUei };
  const actionPath = '/recipient-detail/note';
  // The page's query with the current search and filters, minus or plus the given fields (an empty value removes a field).
  const params = (overrides: Record<string, string>): URLSearchParams => {
    const p = new URLSearchParams(base);
    const current: Record<string, string> = {
      q: filter.q,
      user: filter.user,
      tag: filter.tag,
      start: filter.startDate,
      end: filter.endDate,
      order: newestFirst ? 'newest' : 'oldest',
      ...overrides,
    };
    for (const [k, v] of Object.entries(current)) {
      if (v !== '') p.set(k, v);
    }
    return p;
  };
  const filtersOpen = filter.user !== '' || filter.tag !== '' || filter.startDate !== '' || filter.endDate !== '';
  const clearHref = `${path}?${new URLSearchParams(base).toString()}`;
  // AB#R-82: a link to this page (same filters and order) with one note action step open.
  const pageHref = (extra: Record<string, string>): string => `${path}?${params(extra).toString()}`;
  // AB#R-82, criterion 3: a reply is shown under the note it follows, indented. Replies whose note is not in the list show as notes.
  const shownIds = new Set(notes.map((n) => n.id));
  const repliesOf = new Map<number, RecipientNoteRecord[]>();
  for (const n of notes) {
    if (n.parentId !== null && shownIds.has(n.parentId)) {
      repliesOf.set(n.parentId, [...(repliesOf.get(n.parentId) ?? []), n]);
    }
  }
  const topLevel = notes.filter((n) => n.parentId === null || !shownIds.has(n.parentId));
  // AB#R-82: one note card with its action links and the open step (Edit, Delete confirmation or Follow Up), then its replies.
  const renderNote = (n: RecipientNoteRecord, isReply: boolean): ReactNode => {
    // AB#R-81, criterion 2: an open task past its due date is shown in red.
    const isOverdue = n.taskStatus.toLowerCase() === 'open' && n.taskDueDate !== '' && n.taskDueDate < today;
    // A task is a note with a task status (the server's rule for Mark Complete).
    const noteActionRecord: NoteActionNote = {
      id: n.id,
      authorId: n.createdBy,
      isTask: n.taskStatus !== '',
      taskStatus: n.taskStatus,
      parentNoteId: n.parentId,
    };
    const replies = repliesOf.get(n.id) ?? [];
    return (
      <li
        key={n.id}
        style={{
          background: '#f2f2f2', borderRadius: '4px', padding: '0.75rem', marginBottom: '0.5rem',
          marginLeft: isReply ? '2rem' : undefined,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <span className="badge">{orEmptyDash(n.tag)}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              aria-hidden="true"
              style={{
                width: 32, height: 32, borderRadius: '50%', background: '#1F3864', color: '#FFFFFF',
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 'bold',
              }}
            >
              {initialsOf(n.createdBy)}
            </span>
            <strong>{`${orEmptyDash(n.createdBy)}: ${formatRailTime(n.createdAt)}`}</strong>
          </div>
        </div>
        <p style={{ whiteSpace: 'pre-line', margin: '0.5rem 0 0' }}>{htmlToPlainText(n.text) || EMPTY_VALUE}</p>
        {n.taskDueDate !== '' && (
          <p style={{ margin: '0.5rem 0 0', color: isOverdue ? '#C00000' : undefined }}>
            {`Task Due Date: ${formatDisplayDate(n.taskDueDate)} | Task Status: ${orEmptyDash(n.taskStatus)}`}
          </p>
        )}
        <NoteActions
          note={noteActionRecord}
          user={user}
          actionPath={actionPath}
          hiddenFields={actionFields}
          pageHref={pageHref}
        />
        {deleteNoteId === n.id && canDeleteNote(noteActionRecord, user) && (
          <NoteDeleteConfirm note={noteActionRecord} actionPath={actionPath} hiddenFields={actionFields} cancelHref={pageHref({})} />
        )}
        {editNoteId === n.id && canEditNote(noteActionRecord, user) && (
          <NoteEditForm
            note={noteActionRecord}
            mode="edit"
            text={n.text}
            tag={n.tag}
            actionPath={actionPath}
            hiddenFields={actionFields}
            cancelHref={pageHref({})}
          />
        )}
        {replyNoteId === n.id && canFollowUpNote(noteActionRecord) && (
          <NoteEditForm
            note={noteActionRecord}
            mode="reply"
            text=""
            tag=""
            actionPath={actionPath}
            hiddenFields={actionFields}
            cancelHref={pageHref({})}
          />
        )}
        {replies.length > 0 && (
          <ul style={{ listStyle: 'none', padding: 0, margin: '0.5rem 0 0' }}>{replies.map((r) => renderNote(r, true))}</ul>
        )}
      </li>
    );
  };
  return (
    // AB#R-81, criterion 1: the card is full width under the tabs.
    <section aria-labelledby="recipient-notes-title" id="recipient-notes" className="card" style={{ width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
        <h2 id="recipient-notes-title" style={{ margin: 0 }}>PAM Notes</h2>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <a className="btn-outline" href={`${path}?${params({ order: newestFirst ? 'oldest' : 'newest' }).toString()}`}>
            {newestFirst ? 'New To Old' : 'Old To New'}
          </a>
          <details className="history-filters" open={filtersOpen}>
            <summary className="btn-outline" style={{ display: 'inline-block', cursor: 'pointer', listStyle: 'none' }}>Filters</summary>
            <form method="get" action={path} aria-label="PAM note filters" style={{ marginTop: '0.5rem', minWidth: '16rem' }}>
              {[...params({ user: '', tag: '', start: '', end: '' }).entries()].map(([name, value]) => (
                <input key={name} type="hidden" name={name} value={value} />
              ))}
              <p>
                <label htmlFor="notes-user">User</label>{' '}
                <input id="notes-user" name="user" type="text" defaultValue={filter.user} />
              </p>
              <p>
                <label htmlFor="notes-tag">Note Tag</label>{' '}
                <input id="notes-tag" name="tag" type="text" defaultValue={filter.tag} />
              </p>
              <p>
                <label htmlFor="notes-start">Start Date</label>{' '}
                <input id="notes-start" name="start" type="date" defaultValue={filter.startDate} />
              </p>
              <p>
                <label htmlFor="notes-end">End Date</label>{' '}
                <input id="notes-end" name="end" type="date" defaultValue={filter.endDate} />
              </p>
              <p>
                <button type="submit" className="btn-outline">Apply filters</button>{' '}
                <a id="notes-clear" href={clearHref}>Clear Filters</a>
              </p>
            </form>
          </details>
        </div>
      </div>
      <form method="get" action={path} aria-label="PAM note search" style={{ marginTop: '0.75rem' }}>
        {[...params({ q: '' }).entries()].map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <label htmlFor="notes-search">Search</label>{' '}
        <input id="notes-search" type="search" name="q" defaultValue={filter.q} placeholder="Search notes" />{' '}
        <button type="submit">Search</button>
      </form>
      {notes.length === 0 ? (
        <p>No notes to display</p>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: '0.75rem 0 0' }}>
          {topLevel.map((n) => renderNote(n, false))}
        </ul>
      )}
    </section>
  );
}
