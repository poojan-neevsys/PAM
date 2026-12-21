import type { CSSProperties, ReactNode } from 'react';
import type { Assignment, GrantActivityEntry } from './contactStore';
import { EVENT_TYPE_SENT_EMAIL, parseRoles } from './contactStore';
import { formatStoredDate } from './dataFreshness';
import { formatDisplayDate } from './displayFormat';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { AlertCards } from './PaymentRequestDetail';
import { formatEtDateTime } from './PaymentRequestsQueue';
import { ContactLink, UsaSpendingLink, ValueLink, recipientDetailHref } from './RecordLinks';

// AB#ST-016, criterion 3 (FR-HIS-01): the Recent Activity panel shows this many of the latest history events.
// Assumption: the story gives no count, so the latest 10 events are shown, newest first.
export const GRANT_ACTIVITY_LIMIT = 10;

// AB#ST-016, criterion 2: the grantor roles of Grantor Primary Assignments, in display order.
const PRIMARY_ROLES = ['GMS', 'GMO', 'PO', 'PAO'] as const;

// The role code of a stored role (a "... Assignment" role name is read as its code).
const roleCode = (role: string): string => role.trim().replace(/ Assignment$/, '');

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
  // The latest history events of the grant, newest first.
  activity: GrantActivityEntry[];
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
        <dl style={{ margin: 0 }}>
          <SummaryField label="FAIN">{orEmptyDash(summary.fain)}</SummaryField>
          <SummaryField label="Current Document Number">{orEmptyDash(summary.currentDocumentNumber)}</SummaryField>
          <SummaryField label="Current PMS Budget Period">{periodText(summary.currentBudgetStart, summary.currentBudgetEnd)}</SummaryField>
          <SummaryField label="Overall Project Period">{periodText(summary.projectPeriodStart, summary.projectPeriodEnd)}</SummaryField>
        </dl>
        <dl style={{ margin: 0 }}>
          <SummaryField label="GS Module">{orEmptyDash(summary.gsModule)}</SummaryField>
          <SummaryField label="Grant Program">{orEmptyDash(summary.grantProgram)}</SummaryField>
          <SummaryField label="ACF Program Office">{orEmptyDash(summary.programOffice)}</SummaryField>
          <SummaryField label="OGM Portfolio">{orEmptyDash(summary.portfolio)}</SummaryField>
        </dl>
        <dl style={{ margin: 0 }}>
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
export function activityDetail(e: GrantActivityEntry): string {
  const field = (e.field ?? '').trim();
  if (field !== '') return `${field} changed from ${e.oldValue || EMPTY_VALUE} to ${e.newValue || EMPTY_VALUE}`;
  return e.newValue || e.comment || '';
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
          <dd>{orEmptyDash(rail.recipientState)}</dd>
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
          <dd>{formatStoredDate(rail.ueiExpirationDate) || EMPTY_VALUE}</dd>
        </dl>
      </section>

      {/* AB#ST-016, criterion 3 (FR-HIS-01): the latest events, newest first; a Sent Email event links to the sent email. */}
      <section aria-labelledby="rail-activity-title" id="rail-activity" className="card">
        <h2 id="rail-activity-title">Recent Activity</h2>
        {rail.activity.length === 0 ? (
          <p>No history events.</p>
        ) : (
          <ul>
            {rail.activity.map((e, i) => (
              <li key={`${e.createdAt}-${i}`}>
                <span>{formatEtDateTime(e.createdAt)}</span>{' '}
                <strong>{e.eventType}</strong> by {e.user}
                {activityDetail(e) !== '' && <> - {activityDetail(e)}</>}
                {e.eventTypeId === EVENT_TYPE_SENT_EMAIL && e.emailId > 0 && (
                  <>
                    {' '}
                    <a href={`/sent-emails/${e.emailId}`}>View Email</a>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
}
