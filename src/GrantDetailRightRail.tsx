import { Fragment } from 'react';
import type { Assignment, GrantActivityEntry } from './contactStore';
import { EVENT_TYPE_SENT_EMAIL, parseRoles } from './contactStore';
import { formatStoredDate } from './dataFreshness';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { formatUsd } from './financialSummary';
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
}

// AB#ST-016, criteria 1-3 (FR-GDP-05): the data of the Grant Detail right rail.
export interface GrantRailData {
  // AB#FIX-05, criterion 2 (FR-GDP-03): the Grant Summary card data of the selected grant (the card is shown when given).
  summary?: GrantSummaryData;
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
  usaspendingUrl?: string;
  // AB#PAM-11, criteria 1 and 4 (FR-GDP-03): the grant's stored financial fields (shown, not calculated); not shown when not given.
  financial?: GrantFinancialData;
}

// AB#PAM-11, criteria 1 and 4 (FR-GDP-03): the financial fields of a grant as recorded. Amounts are null when not recorded; dates
// are yyyy-mm-dd and empty when not recorded.
export interface GrantFinancialData {
  totalAwardAmount: number | null;
  totalObligated: number | null;
  totalDrawnDown: number | null;
  availableBalance: number | null;
  currentBudgetStart: string;
  currentBudgetEnd: string;
  gsModule: string;
  updatedAt: string;
}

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
export function periodText(start: string, end: string): string {
  const s = formatStoredDate(start);
  const e = formatStoredDate(end);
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
  // AB#PAM-11, criterion 4: the current budget period is the stored grant value when recorded, else the value the card was given.
  const budgetStart = rail.financial?.currentBudgetStart || rail.summary?.currentBudgetStart || '';
  const budgetEnd = rail.financial?.currentBudgetEnd || rail.summary?.currentBudgetEnd || '';
  return (
    <aside aria-label="Grant details right rail" id="grant-right-rail" style={{ flex: '0 1 320px', minWidth: 260, maxWidth: '100%' }}>
      {/* AB#FIX-05, criterion 2 (FR-GDP-03): the Grant Summary card; a date or value not recorded shows an en dash. */}
      {rail.summary !== undefined && (
        <section aria-labelledby="rail-summary-title" id="rail-summary">
          <h2 id="rail-summary-title">Grant Summary</h2>
          <dl>
            {/* AB#PAM-10, round 2 (screenshot 31): the card's labels and order; each period is one start - end value. */}
            <dt>FAIN</dt>
            <dd>{orEmptyDash(rail.summary.fain)}</dd>
            <dt>Current Document Number</dt>
            <dd>{orEmptyDash(rail.summary.currentDocumentNumber)}</dd>
            <dt>Current PMS Budget Period</dt>
            <dd>{periodText(budgetStart, budgetEnd)}</dd>
            <dt>Overall Project Period</dt>
            <dd>{periodText(rail.summary.projectPeriodStart, rail.summary.projectPeriodEnd)}</dd>
            <dt>Funding Opportunity Number</dt>
            <dd>{orEmptyDash(rail.summary.fundingOpportunityNumber)}</dd>
            {/* AB#PAM-11, criterion 4 (FR-GDP-03): the stored financial fields; an amount not recorded shows an en dash. */}
            {rail.financial !== undefined && (
              <>
                <dt>Total Award Amount</dt>
                <dd>{formatUsd(rail.financial.totalAwardAmount)}</dd>
                <dt>Total Obligated</dt>
                <dd>{formatUsd(rail.financial.totalObligated)}</dd>
                <dt>Total Drawn Down</dt>
                <dd>{formatUsd(rail.financial.totalDrawnDown)}</dd>
                <dt>Available Balance</dt>
                <dd>{formatUsd(rail.financial.availableBalance)}</dd>
                <dt>GS Module</dt>
                <dd>{orEmptyDash(rail.financial.gsModule)}</dd>
                <dt>Last Updated</dt>
                <dd>{rail.financial.updatedAt.trim() === '' ? EMPTY_VALUE : formatEtDateTime(rail.financial.updatedAt)}</dd>
              </>
            )}
          </dl>
        </section>
      )}

      {/* AB#ST-016, criterion 1 (BR-ALR-03, BR-ALR-01): every active alert of the grant as an alert card, in display order. */}
      <section aria-labelledby="rail-alerts-title" id="rail-alerts">
        <h2 id="rail-alerts-title">Grant Alerts</h2>
        {rail.alerts.length === 0 ? <p>No active alerts.</p> : <AlertCards alerts={rail.alerts} />}
      </section>

      {/* AB#ST-016, criterion 2: GMS, GMO, PO and PAO names, each linking to the contact. */}
      <section aria-labelledby="rail-primary-title" id="rail-primary">
        <h2 id="rail-primary-title">Grantor Primary Assignments</h2>
        <dl>
          {PRIMARY_ROLES.map((code) => {
            const people = namesForRole(assignments, code);
            return (
              <Fragment key={code}>
                <dt>{code}</dt>
                <dd>
                  {people.length === 0
                    ? EMPTY_VALUE
                    : people.map((a, i) => (
                        <span key={`${i}-${a.name}-${a.email}`}>
                          {i > 0 ? ', ' : ''}
                          <ContactLink name={a.name} email={a.email} role={code} />
                        </span>
                      ))}
                </dd>
              </Fragment>
            );
          })}
        </dl>
      </section>

      {/* AB#ST-016, criterion 2: the recipient (link), its State and its EIN; an empty value shows an en dash. */}
      <section aria-labelledby="rail-recipient-title" id="rail-recipient">
        <h2 id="rail-recipient-title">Recipient Details</h2>
        <dl>
          <dt>Recipient</dt>
          <dd>
            {rail.recipient.trim() === '' ? EMPTY_VALUE : <ValueLink href={recipientDetailHref(rail.recipient)} value={rail.recipient} />}
          </dd>
          <dt>State</dt>
          <dd>{orEmptyDash(rail.recipientState)}</dd>
          <dt>EIN</dt>
          <dd>{orEmptyDash(rail.ein)}</dd>
        </dl>
        {/* AB#ST-061, criterion 1: the USASpending link of the grant opens in a new tab (shown only when recorded). */}
        {rail.usaspendingUrl !== undefined && rail.usaspendingUrl.trim() !== '' && (
          <p><UsaSpendingLink href={rail.usaspendingUrl} /></p>
        )}
      </section>

      {/* AB#ST-016, criterion 2: the UEI, its registration status and its expiration date; an empty value shows an en dash. */}
      <section aria-labelledby="rail-uei-title" id="rail-uei">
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
      <section aria-labelledby="rail-activity-title" id="rail-activity">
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
