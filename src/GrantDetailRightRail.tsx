import type { CSSProperties, ReactNode } from 'react';
import type { Assignment, GrantActivityEntry } from './contactStore';
import { EVENT_TYPE_SENT_EMAIL, parseRoles } from './contactStore';
import { formatDisplayDate } from './displayFormat';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { AlertCards } from './PaymentRequestDetail';
import { pageRangeLabel } from './Pager';
import type { PageWindow } from './Pager';
import { ContactLink, UsaSpendingLink, ValueLink, recipientDetailHref } from './RecordLinks';

// AB#PAM-14, U-15.5 G-GDP-30 (AC5): the rail reads up to this many of the latest history events (the feed is paged and filtered
// over them). Assumption: the story gives no read limit; 500 is the grid's row cap, so the rail reads the latest 500 events.
export const GRANT_ACTIVITY_LIMIT = 500;

// AB#PAM-14, U-15.5 G-GDP-30 (AC5): events per page of the rail history feed.
export const RAIL_HISTORY_PAGE_SIZE = 5;

// AB#ST-016, criterion 2: the grantor roles of Grantor Primary Assignments, in display order.
const PRIMARY_ROLES = ['GMS', 'GMO', 'PO', 'PAO'] as const;

// The role code of a stored role (a "... Assignment" role name is read as its code).
const roleCode = (role: string): string => role.trim().replace(/ Assignment$/, '');

// AB#R-51, criterion 5 (AC4): the full State/Territory name for a state code (names from docs/reference/lov/states.csv).
// A code not in the list is shown as stored.
const STATE_NAME_BY_CODE: ReadonlyMap<string, string> = new Map(
  [
    ['AK', 'Alaska'], ['AL', 'Alabama'], ['AR', 'Arkansas'], ['AS', 'American Samoa'], ['AZ', 'Arizona'], ['CA', 'California'],
    ['CO', 'Colorado'], ['CT', 'Connecticut'], ['DC', 'District of Columbia'], ['DE', 'Delaware'], ['FL', 'Florida'],
    ['FM', 'Federated States of Micronesia'], ['GA', 'Georgia'], ['GU', 'Guam'], ['HI', 'Hawaii'], ['IA', 'Iowa'], ['ID', 'Idaho'],
    ['IL', 'Illinois'], ['IN', 'Indiana'], ['KS', 'Kansas'], ['KY', 'Kentucky'], ['LA', 'Louisiana'], ['MA', 'Massachusetts'],
    ['MD', 'Maryland'], ['ME', 'Maine'], ['MH', 'Marshall Islands'], ['MI', 'Michigan'], ['MN', 'Minnesota'], ['MO', 'Missouri'],
    ['MP', 'Northern Mariana Islands'], ['MS', 'Mississippi'], ['MT', 'Montana'], ['NC', 'North Carolina'], ['ND', 'North Dakota'],
    ['NE', 'Nebraska'], ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NV', 'Nevada'], ['NY', 'New York'],
    ['OH', 'Ohio'], ['OK', 'Oklahoma'], ['OR', 'Oregon'], ['PA', 'Pennsylvania'], ['PR', 'Puerto Rico'], ['PW', 'Palau'],
    ['RI', 'Rhode Island'], ['SC', 'South Carolina'], ['SD', 'South Dakota'], ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'],
    ['VA', 'Virginia'], ['VI', 'U.S. Virgin Islands'], ['VT', 'Vermont'], ['WA', 'Washington'], ['WI', 'Wisconsin'],
    ['WV', 'West Virginia'], ['WY', 'Wyoming'],
  ]
);
export const stateName = (code: string): string => {
  const key = code.trim().toUpperCase();
  return STATE_NAME_BY_CODE.get(key) ?? code;
};

// AB#FIX-05, criterion 2 (FR-GDP-03): the Grant Summary card of the grant, as recorded (dates yyyy-mm-dd; empty when not recorded).
export interface GrantSummaryData {
  // AB#PAM-10, criterion 2 (FR-GDP-03): the grant's FAIN (the first field of the card).
  fain: string;
  fundingOpportunityNumber: string;
  projectPeriodStart: string;
  projectPeriodEnd: string;
  currentDocumentNumber: string;
  currentBudgetStart: string;
  currentBudgetEnd: string;
  // AB#PAM-14, U-15.2 G-GDP-07 (AC2-AC4): column 2 and column 3 values of the card.
  gsModule: string;
  grantProgram: string;
  programOffice: string;
  portfolio: string;
  region: string;
  // AB#PAM-14, U-15.2 G-GDP-08 (AC4, AC6): the USASpending address of the grant (empty when not recorded).
  usaspendingUrl: string;
}

// AB#PAM-14, U-15.5 G-GDP-27 / G-GDP-30 (AC1, AC2, AC5): the Recent Activity feed as shown: the current page of events (newest first
// unless flipped), the event type filter, the total after the filter, and the query fields the feed's forms and pager keep.
export interface RailActivityView {
  entries: GrantActivityEntry[];
  total: number;
  win: PageWindow;
  newestFirst: boolean;
  // The event type the feed is filtered to ('' for all event types) and the choices of the filter.
  eventType: string;
  eventTypes: string[];
  // Query fields kept by the New To Old form (sort) and by the Filters form (filter), and the path the forms post to.
  sortKeep: [string, string][];
  filterKeep: [string, string][];
  formAction: string;
  hrefFor: (page: number) => string;
}

// AB#ST-016, criteria 1-3 (FR-GDP-05): the data of the Grant Detail right rail.
export interface GrantRailData {
  // Active alerts of the grant (shown as alert cards in BR-ALR-01 order by AlertCards).
  alerts: string[];
  // Recipient of the grant and its State and UEI details, as recorded (empty when not recorded).
  recipient: string;
  recipientState: string;
  // The recipient's EIN and the UEI registration status, as recorded (empty when not recorded).
  ein: string;
  uei: string;
  ueiRegistrationStatus: string;
  ueiExpirationDate: string;
  // The history feed of the grant (its latest events, paged, sorted and filtered by the rail's query fields).
  activity: RailActivityView;
  // AB#ST-061, criterion 1 (UPV2_GRANT.USASPENDING_URL): the grant's USASpending address; empty when not recorded.
  // AB#PAM-14, U-15.2 G-GDP-08: it is shown in the Grant Summary card (see GrantSummaryCard), not in the rail.
  usaspendingUrl?: string;
}

// AB#PAM-14, U-15.2 G-GDP-07 (AC1-AC5): the Grant Summary card, drawn in the main column as its first card. Three columns; each
// value has its bold label above it. An empty value shows an en dash.
const SUMMARY_COLUMNS_STYLE: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.5rem 1.5rem' };
const SUMMARY_LABEL_STYLE: CSSProperties = { fontWeight: 'bold' };
const SUMMARY_VALUE_STYLE: CSSProperties = { margin: 0 };

function SummaryField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt style={SUMMARY_LABEL_STYLE}>{label}</dt>
      <dd style={SUMMARY_VALUE_STYLE}>{children}</dd>
    </div>
  );
}

export function GrantSummaryCard({ summary }: { summary: GrantSummaryData }) {
  return (
    <section aria-labelledby="rail-summary-title" id="rail-summary" className="card">
      <h2 id="rail-summary-title">Grant Summary</h2>
      <div style={SUMMARY_COLUMNS_STYLE}>
        <dl style={{ margin: 0, display: 'block' }}>
          <SummaryField label="FAIN">{orEmptyDash(summary.fain)}</SummaryField>
          <SummaryField label="Current Document Number">{orEmptyDash(summary.currentDocumentNumber)}</SummaryField>
          <SummaryField label="Current PMS Budget Period">{periodText(summary.currentBudgetStart, summary.currentBudgetEnd)}</SummaryField>
          <SummaryField label="Overall Project Period">{periodText(summary.projectPeriodStart, summary.projectPeriodEnd)}</SummaryField>
        </dl>
        <dl style={{ margin: 0, display: 'block' }}>
          <SummaryField label="GS Module">{orEmptyDash(summary.gsModule)}</SummaryField>
          <SummaryField label="Grant Program">{orEmptyDash(summary.grantProgram)}</SummaryField>
          <SummaryField label="ACF Program Office">{orEmptyDash(summary.programOffice)}</SummaryField>
          <SummaryField label="OGM Portfolio">{orEmptyDash(summary.portfolio)}</SummaryField>
        </dl>
        <dl style={{ margin: 0, display: 'block' }}>
          <SummaryField label="Funding Opportunity Number">{orEmptyDash(summary.fundingOpportunityNumber)}</SummaryField>
          <SummaryField label="ACF Region">{orEmptyDash(summary.region)}</SummaryField>
          {/* AB#PAM-14, U-15.2 G-GDP-08 (AC6): the link text is "Open in new tab" (opens a new tab). */}
          <SummaryField label="USA Spending Link">
            {summary.usaspendingUrl.trim() === '' ? EMPTY_VALUE : <UsaSpendingLink href={summary.usaspendingUrl} />}
          </SummaryField>
        </dl>
      </div>
    </section>
  );
}

// AB#PAM-14, U-15.2 G-GDP-25 (AC7): one bordered white row per grantor role (role code bold on the left, names right-aligned).
const PRIMARY_ROW_STYLE: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'baseline',
  gap: '0.5rem',
  background: '#fff',
  border: '1px solid #c4c4c4',
  borderRadius: '4px',
  padding: '0.5rem 0.75rem',
  marginBottom: '0.5rem',
};
const PRIMARY_NAMES_STYLE: CSSProperties = { textAlign: 'right' };

// AB#ST-016, criterion 2: the grantor staff holding one primary role (each name once, alphabetical).
function namesForRole(assignments: Assignment[], code: string): Assignment[] {
  const seen = new Map<string, Assignment>();
  for (const a of assignments) {
    if (a.name.trim() === '') continue;
    if (!parseRoles(a.role).some((r) => roleCode(r) === code)) continue;
    const key = `${a.name}|${a.email}`;
    if (!seen.has(key)) seen.set(key, a);
  }
  return [...seen.values()].sort((x, y) => x.name.localeCompare(y.name));
}

// AB#PAM-10, round 2 (FR-GDP-03): a period as "start - end" (yyyy-mm-dd); an en dash for a side not recorded, and an en dash
// alone when neither side is recorded.
// AB#PAM-14, U-15.2 G-GDP-07 (AC5): a yyyy-mm-dd period date is shown as written (7/1/2024), without a time-zone shift.
export function periodText(start: string, end: string): string {
  const side = (raw: string): string => {
    const shown = formatDisplayDate(raw);
    return shown === EMPTY_VALUE ? '' : shown;
  };
  const s = side(start);
  const e = side(end);
  if (s === '' && e === '') return EMPTY_VALUE;
  return `${s || EMPTY_VALUE} - ${e || EMPTY_VALUE}`;
}

// AB#ST-016, criterion 3: the detail text of a history event (a field change, else the new value or comment).
// AB#PAM-14, U-15.5 G-GDP-29 (AC4): a change reads "DocNumber changed from [old] to [new]." (values in square brackets, a period).
// The History tab uses the same text.
export function activityDetail(e: GrantActivityEntry): string {
  const field = (e.field ?? '').trim();
  if (field !== '') return `${field} changed from [${e.oldValue || EMPTY_VALUE}] to [${e.newValue || EMPTY_VALUE}].`;
  return e.newValue || e.comment || '';
}

// AB#PAM-14, U-15.5 G-GDP-28 (AC3): the event time as "Sep 24, 2026 2:00 AM" (US Eastern time); an en dash when not a date.
export function formatRailTime(raw: string): string {
  const value = raw.trim().replace(' ', 'T');
  if (value === '') return EMPTY_VALUE;
  const d = new Date(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(value) ? `${value}Z` : value);
  if (isNaN(d.getTime())) return EMPTY_VALUE;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(d);
  const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('month')} ${get('day')}, ${get('year')} ${get('hour')}:${get('minute')} ${get('dayPeriod').toUpperCase()}`;
}

// AB#PAM-14, U-15.5 G-GDP-28 (AC3): one light grey card per history event.
const FEED_LIST_STYLE: CSSProperties = { listStyle: 'none', padding: 0, margin: 0 };
const FEED_CARD_STYLE: CSSProperties = { background: '#f2f2f2', borderRadius: '4px', padding: '0.5rem 0.75rem', marginBottom: '0.5rem' };
const FEED_FORM_STYLE: CSSProperties = { display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', marginBottom: '0.5rem' };
const FEED_PAGER_STYLE: CSSProperties = { display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '0.5rem' };
const GEAR_CIRCLE_STYLE: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flex: '0 0 auto',
  width: '1.75rem',
  height: '1.75rem',
  borderRadius: '50%',
  border: '1px solid #7f7f7f',
  lineHeight: 1,
};

// AB#PAM-14, U-15.5 G-GDP-28 (AC3) / AB#ST-022, criterion 2: one grey event card, shared by Recent Activity and the History tab.
// The gear icon sits in a circle; the user (System when none) is bold, then the date and time, the change text and, for an email
// event, the View Email link.
export function ActivityEventCard({ entry: e }: { entry: GrantActivityEntry }) {
  return (
    <div style={FEED_CARD_STYLE}>
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <span aria-hidden="true" style={GEAR_CIRCLE_STYLE}>&#9881;</span>
        <div>
          <strong>{e.user.trim() === '' ? 'System' : e.user}</strong>
          <div>{formatRailTime(e.createdAt)}</div>
          {/* AB#PAM-14, U-15.5 G-GDP-29 (AC4): the change text on its own line. */}
          <div>{activityDetail(e) || e.eventType}</div>
          {e.eventTypeId === EVENT_TYPE_SENT_EMAIL && e.emailId > 0 && (
            <div>
              <a href={`/sent-emails/${e.emailId}`}>View Email</a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// AB#ST-016, criteria 1-3 (FR-GDP-05): the Grant Detail right rail with its panels: Grant Alerts, Grantor Primary Assignments,
// Recipient Details, Recipient UEI Status and Recent Activity. Each panel is a labelled section.
export function GrantDetailRightRail({ rail, assignments }: { rail: GrantRailData; assignments: Assignment[] }) {
  return (
    // AB#PAM-14, U-15.1 G-GDP-05 (AC3): the right rail takes about 26% of the row (ratio 73:26 with the main column).
    <aside aria-label="Grant details right rail" id="grant-right-rail" style={{ flex: '26 1 0', minWidth: 220, maxWidth: '100%' }}>
      {/* AB#ST-016, criterion 1 (BR-ALR-03, BR-ALR-01): every active alert of the grant as an alert card, in display order. */}
      <section aria-labelledby="rail-alerts-title" id="rail-alerts" className="card">
        {/* AB#PAM-14, U-15.4 G-GDP-23 (AC8): the card title is "Alerts". */}
        <h2 id="rail-alerts-title">Alerts</h2>
        {rail.alerts.length === 0 ? <p>No active alerts.</p> : <AlertCards alerts={rail.alerts} />}
      </section>

      {/* AB#ST-016, criterion 2: GMS, GMO, PO and PAO names, each linking to the contact. */}
      <section aria-labelledby="rail-primary-title" id="rail-primary" className="card">
        <h2 id="rail-primary-title">Grantor Primary Assignments</h2>
        {PRIMARY_ROLES.map((code) => {
          const people = namesForRole(assignments, code);
          return (
            <div key={code} className="grantor-primary-row" style={PRIMARY_ROW_STYLE}>
              <strong>{code}</strong>
              <span style={PRIMARY_NAMES_STYLE}>
                {people.length === 0
                  ? EMPTY_VALUE
                  : people.map((a, i) => (
                      <span key={`${i}-${a.name}-${a.email}`}>
                        {i > 0 ? ', ' : ''}
                        <ContactLink name={a.name} email={a.email} role={code} />
                      </span>
                    ))}
              </span>
            </div>
          );
        })}
      </section>

      {/* AB#ST-016, criterion 2: the recipient (link), its State and its EIN; an empty value shows an en dash. */}
      <section aria-labelledby="rail-recipient-title" id="rail-recipient" className="card">
        <h2 id="rail-recipient-title">Recipient Details</h2>
        <dl>
          <dt>Recipient</dt>
          <dd>
            {/* AB#PAM-14, U-15.2 G-GDP-26 (AC8): the recipient name is shown in uppercase; the link keeps the stored name. */}
            {rail.recipient.trim() === '' ? EMPTY_VALUE : <ValueLink href={recipientDetailHref(rail.recipient)} value={rail.recipient.toUpperCase()} />}
          </dd>
          {/* AB#PAM-14, U-15.2 G-GDP-26 (AC8): the label is "State/Territory". */}
          <dt>State/Territory</dt>
          <dd>{rail.recipientState.trim() === '' ? EMPTY_VALUE : stateName(rail.recipientState)}</dd>
          <dt>EIN</dt>
          <dd>{orEmptyDash(rail.ein)}</dd>
        </dl>
      </section>

      {/* AB#ST-016, criterion 2: the UEI, its registration status and its expiration date; an empty value shows an en dash. */}
      <section aria-labelledby="rail-uei-title" id="rail-uei" className="card">
        <h2 id="rail-uei-title">Recipient UEI Status</h2>
        <dl>
          <dt>UEI</dt>
          <dd>{orEmptyDash(rail.uei)}</dd>
          <dt>Registration Status</dt>
          <dd>{orEmptyDash(rail.ueiRegistrationStatus)}</dd>
          <dt>Expiration Date</dt>
          {/* AB#R-48, AC3: the stored date is shown as written (2/26/2027 for 2027-02-26), the same as Recipient Detail. */}
          <dd>{formatDisplayDate(rail.ueiExpirationDate.trim().slice(0, 10))}</dd>
        </dl>
      </section>

      {/* AB#ST-016, criterion 3 (FR-HIS-01): the latest events; a Sent Email event links to the sent email.
          AB#PAM-14, U-15.5 G-GDP-27 (AC1, AC2): New To Old flips the order and Filters filters by event type.
          AB#PAM-14, U-15.5 G-GDP-30 (AC5): five events a page, with the "1 - 5 of 18" count and < > arrows. */}
      <section aria-labelledby="rail-activity-title" id="rail-activity" className="card">
        <h2 id="rail-activity-title">Recent Activity</h2>
        <form method="get" action={rail.activity.formAction} style={FEED_FORM_STYLE}>
          {rail.activity.sortKeep.map(([k, v], i) => (
            <input key={`sort-${i}-${k}`} type="hidden" name={k} value={v} />
          ))}
          <button type="submit" name="feedOrder" value={rail.activity.newestFirst ? 'oldest' : 'newest'}>
            <span aria-hidden="true">&#8645;</span> New To Old
          </button>
        </form>
        <form method="get" action={rail.activity.formAction} style={FEED_FORM_STYLE}>
          {rail.activity.filterKeep.map(([k, v], i) => (
            <input key={`filter-${i}-${k}`} type="hidden" name={k} value={v} />
          ))}
          <label htmlFor="rail-feed-type">Event type</label>
          <select id="rail-feed-type" name="feedType" defaultValue={rail.activity.eventType}>
            <option value="">All event types</option>
            {rail.activity.eventTypes.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <button type="submit">
            {/* AB#PAM-14, U-15.5 G-GDP-27 (AC1): the funnel icon of the Filters button. */}
            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" focusable="false" style={{ verticalAlign: '-1px', marginRight: '0.25rem' }}>
              <path d="M1 2h14L10 8.5V14l-4-2V8.5z" fill="currentColor" />
            </svg>
            Filters
          </button>
        </form>
        {rail.activity.total === 0 ? (
          <p>No history events.</p>
        ) : (
          <>
            <ul style={FEED_LIST_STYLE}>
              {rail.activity.entries.map((e, i) => (
                <li key={`${e.createdAt}-${i}`}>
                  <ActivityEventCard entry={e} />
                </li>
              ))}
            </ul>
            <nav aria-label="Recent Activity pages" style={FEED_PAGER_STYLE}>
              {rail.activity.win.page > 1 ? (
                <a href={rail.activity.hrefFor(rail.activity.win.page - 1)} aria-label="Previous page">&#8249;</a>
              ) : (
                <span aria-hidden="true" style={{ color: '#A6A6A6' }}>&#8249;</span>
              )}
              <span>{pageRangeLabel(rail.activity.total, rail.activity.win)}</span>
              {rail.activity.win.page < rail.activity.win.pages ? (
                <a href={rail.activity.hrefFor(rail.activity.win.page + 1)} aria-label="Next page">&#8250;</a>
              ) : (
                <span aria-hidden="true" style={{ color: '#A6A6A6' }}>&#8250;</span>
              )}
            </nav>
          </>
        )}
      </section>
    </aside>
  );
}
