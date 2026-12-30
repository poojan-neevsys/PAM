import { Children, cloneElement, isValidElement } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { EventLogEntry, PaymentQueueRow, PaymentRequestEmail, PaymentRequestGrantLine } from './contactStore';
import { formatEtDateTime, sortAlertsByDisplayOrder } from './PaymentRequestsQueue';
import {
  displayRequestStatus,
  isDecidedRequest,
  paymentRequestAlertList,
  RETURN_OF_FUNDS_BANNER_TITLE,
  statusBanners,
} from './paymentRequestAlerts';
import type { StatusBannerTone } from './paymentRequestAlerts';
import { EmailLink, EmailLinks } from './EmailLink';
import { grantDetailHref, grantProgramHref, recipientDetailHref } from './RecordLinks';
import type { PaymentRequestAttachment } from './mpaIntake';
import { htmlToPlainText } from './displayFormat';
import { EMPTY_VALUE } from './emptyValue';
import { financialSummaryRows, formatUsd, remainingAmount } from './financialSummary';
import type { PmsFinancialLine } from './financialSummary';

// AB#PAM-14, G-PRD-08, G-PRD-09 (AC3, AC4; BR-ALR-03): detail-page banner cards. Warning, error and success each have a
// background, an icon colour and a left bar. The text is the normal dark body colour (var(--text)).
const BANNER_KINDS = {
  warning: { background: '#FFFBF4', icon: '#FFA800', bar: '#FFA800' },
  error: { background: '#FFF5F5', icon: '#DE0037', bar: '#DE0037' },
  success: { background: '#ECF3EC', icon: '#005C0F', bar: '#005C0F' },
} as const;
type BannerKind = keyof typeof BANNER_KINDS;
const bannerStyle = (k: BannerKind): CSSProperties => ({
  background: BANNER_KINDS[k].background,
  color: 'var(--text)',
  borderLeft: `4px solid ${BANNER_KINDS[k].bar}`,
  // AB#PAM-15, G-PRD-09 (AC1): a compact card, one line of text with its icon.
  padding: '6px 12px',
  marginBottom: '8px',
  lineHeight: 1.3,
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
});

// AB#PAM-15, G-PRD-09 (AC1): the banner text is one row; the paragraphs of a banner sit side by side with no margin.
const BANNER_TEXT_STYLE: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  columnGap: '0.75rem',
  minWidth: 0,
};

// AB#PAM-14, G-PRD-09 (AC3): the warning icon is a triangle with "!", the error icon a circle with "!", the success icon a check.
function BannerIcon({ kind }: { kind: BannerKind }) {
  const color = BANNER_KINDS[kind].icon;
  if (kind === 'warning') {
    return (
      <svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 16 16" data-icon="exclamation-triangle" style={{ flexShrink: 0, marginTop: '2px' }}>
        <path d="M8 1 L15.5 14.5 H0.5 Z" fill={color} />
        <rect x="7" y="5.5" width="2" height="5" rx="1" fill="#ffffff" />
        <circle cx="8" cy="12.2" r="1" fill="#ffffff" />
      </svg>
    );
  }
  if (kind === 'error') {
    return (
      <svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 16 16" data-icon="exclamation-circle" style={{ flexShrink: 0, marginTop: '2px' }}>
        <circle cx="8" cy="8" r="8" fill={color} />
        <rect x="7" y="3.5" width="2" height="6" rx="1" fill="#ffffff" />
        <circle cx="8" cy="11.9" r="1.1" fill="#ffffff" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 16 16" data-icon="check" style={{ flexShrink: 0, marginTop: '2px' }}>
      <path d="M2.5 8.5 L6.5 12.5 L13.5 4" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// AB#PAM-14, G-PRD-08, G-PRD-09: one banner card (role status) with its icon and content.
function Banner({ kind, className, children }: { kind: BannerKind; className?: string; children: ReactNode }) {
  return (
    <div role="status" className={className} style={bannerStyle(kind)}>
      <BannerIcon kind={kind} />
      <div style={BANNER_TEXT_STYLE}>
        {Children.map(children, (c) => (isValidElement<{ style?: CSSProperties }>(c) ? cloneElement(c, { style: { margin: 0 } }) : c))}
      </div>
    </div>
  );
}

// AB#ST-021 (FR-MPA-12, BAN-01 to BAN-04): status banners. Yellow is a warning, red an error.
const STATUS_BANNER_KIND: Record<StatusBannerTone, BannerKind> = {
  yellow: 'warning',
  red: 'error',
};

// AB#PAM-14, U-15.4 G-GDP-24 (AC9); AB#R-51, criterion 4 (BR-ALR-03): each alert card takes the background, icon and icon colour of
// its BR-ALR-03 group. Info (blue) is the default; the card has a left border in the icon colour.
interface AlertCardTone {
  background: string;
  color: string;
  icon: 'info' | 'triangle' | 'exclamation';
}
const ALERT_TONE_INFO: AlertCardTone = { background: '#EAF6F8', color: '#336A90', icon: 'info' };
const ALERT_TONE_WARNING: AlertCardTone = { background: '#FFFBF4', color: '#FFA800', icon: 'triangle' };
const ALERT_TONE_ERROR: AlertCardTone = { background: '#FFF5F5', color: '#DE0037', icon: 'exclamation' };
const ALERT_TONE_ERROR_TRIANGLE: AlertCardTone = { background: '#FFF5F5', color: '#DE0037', icon: 'triangle' };
const ALERT_TONE_SUCCESS: AlertCardTone = { background: '#ECF3EC', color: '#005C0F', icon: 'info' };
const ALERT_TONE_NEUTRAL: AlertCardTone = { background: '#E9E9E9', color: '#555555', icon: 'info' };
const toneEntries = (names: string[], tone: AlertCardTone): [string, AlertCardTone][] => names.map((n) => [n, tone]);
// The BR-ALR-03 groups by alert name. An alert not listed here takes the info tone (the BR-ALR-03 default).
const ALERT_TONE_BY_NAME: ReadonlyMap<string, AlertCardTone> = new Map<string, AlertCardTone>([
  ...toneEntries(['SF-425 Delinquent', 'SF-425 Review', 'UEI Exp 30 Days', 'No Draw 180+ Days', 'PmtReq Pending', 'PmtReq Due Soon'], ALERT_TONE_WARNING),
  // AB#R-51, criterion 4 (BR-ALR-03): UEI Exp 60 Days is the info (blue) tone.
  ...toneEntries(['UEI Exp 60 Days'], ALERT_TONE_INFO),
  ...toneEntries(['SF-425 Delinquent 14+ Days', 'SF-425 Review 14+ Days', 'UEI Expired', 'PmtReq Overdue'], ALERT_TONE_ERROR),
  ...toneEntries(['Closeout Past Due'], ALERT_TONE_ERROR_TRIANGLE),
  ...toneEntries(['Closeout Ready'], ALERT_TONE_SUCCESS),
  ...toneEntries(['Closeout Period', 'UEI Exp 120 Days', 'No Draw 90 Days'], ALERT_TONE_NEUTRAL),
]);
const alertTone = (name: string): AlertCardTone => ALERT_TONE_BY_NAME.get(name) ?? ALERT_TONE_INFO;
const alertCardStyle = (tone: AlertCardTone): CSSProperties => ({
  background: tone.background,
  borderLeft: `4px solid ${tone.color}`,
  padding: '0.5rem 0.75rem',
  marginBottom: '0.5rem',
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
});

// AB#R-51, criterion 4 (BR-ALR-03): the alert card icon follows the card's tone: a triangle with "!" (warning), a circle with "!"
// (error) or a circle with "i" (info, success, neutral). Alert cards show the short alert name (for example "UEI Exp 30 Days").
function AlertIcon({ tone }: { tone: AlertCardTone }) {
  if (tone.icon === 'triangle') {
    return (
      <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" data-icon="exclamation-triangle" style={{ flexShrink: 0 }}>
        <path d="M8 1 L15.5 14.5 H0.5 Z" fill={tone.color} />
        <rect x="7" y="5.5" width="2" height="5" rx="1" fill="#ffffff" />
        <circle cx="8" cy="12.2" r="1" fill="#ffffff" />
      </svg>
    );
  }
  if (tone.icon === 'exclamation') {
    return (
      <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" data-icon="exclamation-circle" style={{ flexShrink: 0 }}>
        <circle cx="8" cy="8" r="8" fill={tone.color} />
        <rect x="7" y="3.5" width="2" height="6" rx="1" fill="#ffffff" />
        <circle cx="8" cy="11.9" r="1.1" fill="#ffffff" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" data-icon="info" style={{ flexShrink: 0 }}>
      <circle cx="8" cy="8" r="8" fill={tone.color} />
      <rect x="7" y="7" width="2" height="5" rx="1" fill="#ffffff" />
      <circle cx="8" cy="4.6" r="1.1" fill="#ffffff" />
    </svg>
  );
}

// AB#ST-004, criteria 2-3 (BR-ALR-01, BR-ALR-03): one alert card per alert, in display order, with its full name.
export function AlertCards({ alerts }: { alerts: readonly string[] }) {
  return (
    <>
      {sortAlertsByDisplayOrder(alerts).map((a, i) => {
        const tone = alertTone(a);
        return (
          <div key={`${i}-${a}`} className="alert-card" style={alertCardStyle(tone)}>
            <AlertIcon tone={tone} />
            <span>{a}</span>
          </div>
        );
      })}
    </>
  );
}

// AB#ST-015, criterion 1 (FR-GDP-04): one payment request alert card at the top of Grant Detail. The card names the alert
// ("Payment Request Pending", "Payment Request Due Soon" or "Payment Request Overdue") and its Request ID links to the
// Payment Request Detail. alert is the stored tag (for example 'PmtReq Pending').
export interface PaymentRequestAlertCardItem {
  alert: string;
  requestId: string;
  href: string;
}

// AB#PAM-10, criterion 5 (FR-GDP-04): up to this many payment request alerts show one card each; more show as one card with a count
// and a link to the Payment Requests Queue.
export const PAYMENT_REQUEST_ALERT_CARD_LIMIT = 3;

// The card name of each stored payment request tag (the spelled-out names the Grant Detail cards use).
const PAYMENT_REQUEST_CARD_NAMES: Readonly<Record<string, string>> = {
  'PmtReq Pending': 'Payment Request Pending',
  'PmtReq Due Soon': 'Payment Request Due Soon',
  'PmtReq Overdue': 'Payment Request Overdue',
};

export function PaymentRequestAlertCards({ items }: { items: readonly PaymentRequestAlertCardItem[] }) {
  if (items.length > PAYMENT_REQUEST_ALERT_CARD_LIMIT) {
    // Assumption: the count card takes the warning tone (the story gives no tone for a mixed count).
    return (
      <div className="alert-card" style={alertCardStyle(ALERT_TONE_WARNING)}>
        <AlertIcon tone={ALERT_TONE_WARNING} />
        <span>
          {items.length} Payment Request alerts <a href="/payment-requests">View Payment Requests</a>
        </span>
      </div>
    );
  }
  return (
    <>
      {items.map((item) => {
        const tone = alertTone(item.alert);
        return (
          <div key={`${item.requestId}-${item.alert}`} className="alert-card" style={alertCardStyle(tone)}>
            <AlertIcon tone={tone} />
            <span>
              {PAYMENT_REQUEST_CARD_NAMES[item.alert] ?? item.alert} Request ID: <a href={item.href}>{item.requestId}</a>
            </span>
          </div>
        );
      })}
    </>
  );
}

// ST-012 (FR-MPA-04): Payment Request Detail. Tabs: Request Information (default), Emails, Notes, History.
// AB#PAM-12, U-07 criterion 2 (FR-MPA-04): the Notes tab is listed in the Appian order.
export type DetailTab = 'info' | 'emails' | 'notes' | 'history';

export const DETAIL_TABS: { key: DetailTab; label: string }[] = [
  { key: 'info', label: 'Request Information' },
  { key: 'emails', label: 'Emails' },
  { key: 'notes', label: 'Notes' },
  { key: 'history', label: 'History' },
];

export function parseDetailTab(value: string | null): DetailTab {
  return value === 'emails' || value === 'notes' || value === 'history' ? value : 'info';
}

// ST-012 AC2: Status Tracker steps in order. Completed steps are green, the current step is highlighted and later
// steps are grey. A cancelled request shows Cancelled.
// AB#PAM-14, G-PRD-13: the labels of the steps depend on the state (see trackerStates). Default: routed, waiting.
export const TRACKER_STEPS = ['Request Received', 'Routed', 'In Review', 'Decision'] as const;
export type TrackerState = 'completed' | 'current' | 'later' | 'problem';

// ST-012 AC2: position of a request in the tracker from its stored status (PAM_WF_PAYMENT_REQUEST.STATUS) and its
// decision (payment_request.decision). Needs Routing = step 2 (index 1), Open (routed) = In Review (index 2),
// a recorded decision = Decision (index 3); a request without a known status is at Request Received (index 0).
// Assumption: a STATUS of 'Cancelled' is the cancelled state.
export function trackerPosition(status: string, decision: string): { currentIndex: number; cancelled: boolean } {
  const s = status.trim().toLowerCase();
  if (s === 'cancelled') return { currentIndex: 0, cancelled: true };
  // AB#ST-029, criterion 3: a terminal stored status (Approved, Rejected, Return of Funds) is at the Decision step.
  if (decision.trim() !== '' || ['approved', 'rejected', 'return of funds'].includes(s)) {
    return { currentIndex: 3, cancelled: false };
  }
  if (s === 'open') return { currentIndex: 2, cancelled: false };
  if (s === 'needs routing') return { currentIndex: 1, cancelled: false };
  return { currentIndex: 0, cancelled: false };
}

// AB#PAM-14, G-PRD-12 (AC6-AC8): always four steps. When problem is true (Needs Routing), the current step is a problem
// step (orange "!"). Assumption: a cancelled request keeps the four steps, all later (no current step); the Cancelled
// banner shows the cancellation.
// AB#PAM-14, G-PRD-13 (AC1-AC3): the labels by state. Not routed: Request Received - Needs Routing (!) - In Review - Decision.
// Routed, waiting: Request Received - Routed - In Review (current) - Decision. Decided: Request Received - Routed - Reviewed -
// Return of Funds Finalized (for a Return of Funds) or Decision, all completed (green).
// Assumption: a decided request other than Return of Funds keeps the label Decision for its last step.
export function trackerStates(
  currentIndex: number,
  cancelled: boolean,
  problem = false,
  decided = false,
  returnOfFunds = false
): { label: string; state: TrackerState }[] {
  const labels: string[] = [
    TRACKER_STEPS[0],
    problem ? 'Needs Routing' : 'Routed',
    decided ? 'Reviewed' : TRACKER_STEPS[2],
    decided && returnOfFunds ? 'Return of Funds Finalized' : TRACKER_STEPS[3],
  ];
  return labels.map((label, i) => ({
    label,
    state: cancelled
      ? 'later'
      : decided
        ? 'completed'
        : i < currentIndex ? 'completed' : i === currentIndex ? (problem ? 'problem' : 'current') : 'later',
  }));
}

// AB#PAM-14, G-PRD-12 (AC6-AC8): the icon inside a step circle. Done is a white check, a problem step a white "!".
function TrackerMarker({ state }: { state: TrackerState }) {
  if (state === 'completed') {
    return (
      <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16">
        <path d="M3 8.5 L6.5 12 L13 4.5" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (state === 'problem') {
    return (
      <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16">
        <rect x="7" y="3.5" width="2" height="6" rx="1" fill="#ffffff" />
        <circle cx="8" cy="11.9" r="1.1" fill="#ffffff" />
      </svg>
    );
  }
  return null;
}

// AB#PAM-15, G-PRD-21 (AC3): a stored yyyy-mm-dd date is shown as M/D/YYYY (no leading zeros); a missing or
// unreadable date is an en dash.
export function formatMdyDate(value: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((value ?? '').trim());
  if (!m) return EMPTY_VALUE;
  return `${Number(m[2])}/${Number(m[3])}/${m[1]}`;
}

// AB#PAM-15, G-PRD-21 (AC3): a period is "M/D/YYYY - M/D/YYYY"; a missing side shows an en dash.
export function formatPeriod(start: string | null | undefined, end: string | null | undefined): string {
  if ((start ?? '').trim() === '' && (end ?? '').trim() === '') return EMPTY_VALUE;
  return `${formatMdyDate(start)} - ${formatMdyDate(end)}`;
}

// AB#PAM-15, G-PRD-21 (AC2): Grant Type is "Discretionary" or "Non-Discretionary" from the stored funding type.
export function grantTypeLabel(fundingType: string | null | undefined): string {
  const raw = fundingType ?? '';
  const key = raw.replace(/[^a-z]/gi, '').toUpperCase();
  if (key === '') return EMPTY_VALUE;
  if (key === 'NONDISCRETIONARY') return 'Non-Discretionary';
  if (key === 'DISCRETIONARY') return 'Discretionary';
  return raw;
}

// ST-012 AC5: amounts are shown as currency. A value is an amount when the changed field is an amount field.
// AB#ST-012, criterion 5: "1500", "1,500" and "$1,500.00" are all amounts; other values are shown unchanged.
export function formatAmountValue(value: string | null | undefined): string {
  const t = (value ?? '').trim().replace(/^\$/, '').replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return value ?? '';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(t));
}

export const isAmountField = (field: string | undefined): boolean => /amount/i.test(field ?? '');

function historyValue(e: EventLogEntry, value: string): string {
  return isAmountField(e.field) ? formatAmountValue(value) : value;
}

// AB#ST-014, criterion 5: a field change is logged as "<Field> changed from X to Y" (for example "Request Reason changed
// from X to Y"). An event with its own comment keeps the comment.
export function historyComment(e: EventLogEntry): string {
  if ((e.comment ?? '').trim() !== '' || e.eventType !== 'Request Changed' || !e.field) return e.comment;
  return `${e.field} changed from ${historyValue(e, e.oldValue)} to ${historyValue(e, e.newValue)}`;
}

// ST-013 (FR-MPA-05, BR-MPA-03): actions offered by request state, in display order. Cancel is always last
// (AC6). Open decisions D-002 (who may decide) and D-009 (exact deadline) are not decided here; see the summary.
export interface RequestActionState {
  // Stored STATUS (PAM_WF_PAYMENT_REQUEST.STATUS): 'Needs Routing', 'Open', 'In Review' or 'Cancelled'.
  status: string;
  // Recorded decision; a non-empty value means the request is decided (Approved, Rejected, Return of Funds).
  decision: string;
  // Request reason from the intake details.
  requestReason: string;
  // Due time of the request; an unparseable value means no due time is known.
  dueAt: string;
  nowMs: number;
}

export function requestActions(s: RequestActionState): string[] {
  const status = s.status.trim().toLowerCase();
  // AC5: decided or cancelled requests are read-only. AB#ST-029, criterion 3: Approved, Rejected, Cancelled and
  // Return of Funds (or any recorded decision) are decided, so no action is offered.
  if (isDecidedRequest({ status: s.status, decision: s.decision }) || status === 'cancelled') return [];
  // AC2-AC4: 'in review' is the routed (Open) state shown as In Review in the tracker.
  if (status !== 'needs routing' && status !== 'open' && status !== 'in review') return [];
  // AC4 / BR-MPA-03: an undecided request past its due time is Overdue (routed or not); only Cancel remains.
  // Open decision D-009: whether the exact due instant (now == due) is Overdue is unresolved, so only the
  // instants after the due time, where BR-MPA-03 and BR-MPA-70 agree, are encoded here. Question raised; not decided.
  const dueMs = Date.parse(s.dueAt);
  if (!Number.isNaN(dueMs) && s.nowMs > dueMs) return ['Cancel'];
  // AC1: Needs Routing (not overdue).
  if (status === 'needs routing') return ['Update Routing', 'Update Request', 'Cancel'];
  // AC3: Open / In Review with reason Return of Funds.
  const reason = s.requestReason.trim().toLowerCase();
  // AB#PAM-14, G-PRD-06 (DEC "reason not Return of Funds"): an empty Request Reason offers no Confirm Return of Funds.
  // AB#ST-016, criterion 1: Approve is offered; its flow opens the Update Request form first when the Request Reason or
  // Requested Amount is empty. AB#ST-018, criterion 1 (BR-MPA-22): Reject is offered with an empty reason too.
  if (reason === '') {
    return ['Approve', 'Reject', 'Update Routing', 'Update Request', 'Cancel'];
  }
  if (reason === 'return of funds') {
    return ['Confirm Return of Funds', 'Update Routing', 'Update Request', 'Cancel'];
  }
  // AC2: Open / In Review with any other reason.
  return ['Approve', 'Reject', 'Update Routing', 'Update Request', 'Cancel'];
}

// AB#R-67, criteria 1 and 3: the Financial Summary values of one grant. They are totals over the PMS lines of the grant's
// document number. Budget Period and PMS Status show once each; CAN(s) is one line with "; " between values.
// Remaining = Authorized - Disbursed - Expired, never below $0.00 (remainingAmount).
export interface FinancialGrantBlock {
  budgetPeriod: string[];
  pmsStatus: string[];
  can: string;
  authorized: string;
  charged: string;
  disbursed: string;
  expired: string;
  remaining: string;
}

const uniqueValues = (values: readonly string[]): string[] => [...new Set(values)];
const sumOf = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);

export function financialGrantBlock(lines: readonly PmsFinancialLine[]): FinancialGrantBlock {
  const rows = financialSummaryRows(lines, 'all');
  const budgetPeriod = uniqueValues(rows.map((r) => r.obligationPeriod));
  const pmsStatus = uniqueValues(rows.flatMap((r) => r.pmsStatuses));
  const cans = uniqueValues(lines.map((l) => (l.can ?? '').trim()).filter((c) => c !== ''));
  if (lines.length === 0) {
    return {
      budgetPeriod, pmsStatus, can: EMPTY_VALUE, authorized: EMPTY_VALUE, charged: EMPTY_VALUE,
      disbursed: EMPTY_VALUE, expired: EMPTY_VALUE, remaining: EMPTY_VALUE,
    };
  }
  const authorized = sumOf(lines.map((l) => l.authorized));
  const charged = sumOf(lines.map((l) => l.charged));
  const disbursed = sumOf(lines.map((l) => l.disbursed));
  // A null expired amount is not a value; the total is null only when no line has one.
  const knownExpired = lines.map((l) => l.expired).filter((v): v is number => v !== null && Number.isFinite(v));
  const expired = knownExpired.length === 0 ? null : sumOf(knownExpired);
  return {
    budgetPeriod,
    pmsStatus,
    can: cans.length === 0 ? EMPTY_VALUE : cans.join('; '),
    authorized: formatUsd(authorized),
    charged: formatUsd(charged),
    disbursed: formatUsd(disbursed),
    expired: formatUsd(expired),
    remaining: formatUsd(remainingAmount(authorized, disbursed, expired)),
  };
}

const NOT_AVAILABLE = 'Not available';
// AB#PAM-14, G-PRD-16 (AC2): a missing value shows the en dash.
// A missing (undefined or null) value is shown as the dash too.
const shown = (v: string | null | undefined): string => ((v ?? '').trim() === '' ? EMPTY_VALUE : (v ?? ''));

// AB#R-67, criterion 2 and AC2 / AC3: a link value (FAIN, Grant Program, Recipient) is a link; an empty value shows the dash.
function ShownLink({ href, value }: { href: string; value: string | null | undefined }) {
  if ((value ?? '').trim() === '') return <>{EMPTY_VALUE}</>;
  return <a href={href}>{value}</a>;
}

// AB#PAM-14, G-PRD-14 / G-PRD-17 (AC1, AC3, AC4): a card's field row, one line that does not wrap.
const CARD_ROW_STYLE: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
  gap: '16px',
  margin: '0 0 12px',
};

// AB#PAM-14, G-PRD-17 (AC3-AC5): one labelled field of the Financial Summary; one value per line (CAN, PMS Status, ...).
function FinancialField({ label, values }: { label: string; values: string[] }) {
  const items = values.length === 0 ? [EMPTY_VALUE] : values;
  return (
    <div>
      {/* AB#R-67, criterion 1: the label is bold and sits above its value. */}
      <dt style={{ fontWeight: 'bold' }}>{label}</dt>
      <dd>
        {items.map((v, i) => (
          <span key={`${i}-${v}`} style={{ display: 'block' }}>{v}</span>
        ))}
      </dd>
    </div>
  );
}

// AB#R-71, criterion 4 (AC4): the Emails tab tag of a sent email. Sent is green, Waiting yellow and Failed red (the colours of
// the banner cards). Received emails have no status and show the dash.
const EMAIL_STATUS_TAG: Record<'Sent' | 'Waiting' | 'Failed', { kind: BannerKind; label: string }> = {
  Sent: { kind: 'success', label: 'Sent' },
  Waiting: { kind: 'warning', label: 'Waiting' },
  Failed: { kind: 'error', label: 'Failed' },
};
function EmailStatusTag({ status }: { status: PaymentRequestEmail['status'] }) {
  if (!status) return <>{EMPTY_VALUE}</>;
  const tag = EMAIL_STATUS_TAG[status];
  return (
    <span
      className={`email-status-tag email-status-${status.toLowerCase()}`}
      style={{
        display: 'inline-block',
        padding: '0 8px',
        borderRadius: '4px',
        borderLeft: `4px solid ${BANNER_KINDS[tag.kind].bar}`,
        background: BANNER_KINDS[tag.kind].background,
        color: 'var(--text)',
        fontWeight: 'bold',
        whiteSpace: 'nowrap',
      }}
    >
      {tag.label}
    </span>
  );
}

// AB#PAM-14, G-PRD-18 (AC6): the sender as plain text, "Name <address>" (the address alone when there is no name).
const fromText = (e: PaymentRequestEmail): string =>
  e.senderName === '' ? e.senderEmail : `${e.senderName} <${e.senderEmail}>`;

// AB#PAM-14, G-PRD-18 (AC6): a list of addresses (separated by ";" or ",") as plain text, joined by "; ". Empty gives ''.
const addressListText = (value: string): string =>
  value.split(/[;,]/).map((a) => a.trim()).filter((a) => a !== '').join('; ');

// AB#ST-003, criterion 5: the sender's address is a mailto link; the sender's name stays as text.
function FromLink({ e }: { e: PaymentRequestEmail }) {
  if (e.senderName === '') return <EmailLink address={e.senderEmail} />;
  return (
    <>
      {`${e.senderName} <`}
      <EmailLink address={e.senderEmail} />
      {'>'}
    </>
  );
}

// AB#PAM-15, G-PRD-21 (AC3): a stored yyyy-mm-dd date as M/D/YYYY; a missing value shows the en dash.
export function formatPeriodDate(value: string): string {
  const v = value.trim();
  if (v === '') return EMPTY_VALUE;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  return m ? `${Number(m[2])}/${Number(m[3])}/${m[1]}` : v;
}

// AB#PAM-15, G-PRD-21 (AC3): a period as "M/D/YYYY - M/D/YYYY"; a missing side shows the en dash, and no dates give the en dash.
export function formatGrantPeriod(start: string, end: string): string {
  if (start.trim() === '' && end.trim() === '') return EMPTY_VALUE;
  return `${formatPeriodDate(start)} - ${formatPeriodDate(end)}`;
}

// AB#PAM-15, G-PRD-21 (AC2): Grant Type as "Discretionary" or "Non-Discretionary"; an unrecorded type shows the en dash.
export function formatGrantType(value: string): string {
  const key = value.trim().toLowerCase().replace(/[\s_-]/g, '');
  if (key === '') return EMPTY_VALUE;
  if (key === 'discretionary') return 'Discretionary';
  if (key === 'nondiscretionary') return 'Non-Discretionary';
  return value.trim();
}

// AB#ST-016, criterion 3 (BAN-05): the decision date as M/D/YYYY (Eastern time, as the other dates of the detail page).
export function formatEtDate(value: string): string {
  const t = Date.parse(value.trim());
  if (value.trim() === '' || Number.isNaN(t)) return '';
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(new Date(t));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('month')}/${part('day')}/${part('year')}`;
}

// AB#PAM-12, U-07 criterion 4: the Sent date and time of the original email, with the Eastern zone name (EST or EDT for the date).
// formatEtDateTime gives the time without a zone; the zone name is taken from the same instant.
export function formatSentDateTime(value: string): string {
  const base = formatEtDateTime(value);
  if (base === '') return '';
  const t = Date.parse(value.trim());
  const zone = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'short' })
    .formatToParts(new Date(t))
    .find((p) => p.type === 'timeZoneName')?.value ?? 'ET';
  return `${base} ${zone}`;
}

// AB#PAM-10, criterion 4: the attachments kept with the request (file name, type and size). The content is not shown here.
export function PaymentRequestAttachmentList({ attachments }: { attachments: readonly PaymentRequestAttachment[] }) {
  if (attachments.length === 0) return <p>No attachments.</p>;
  return (
    <div className="table-scroll">
      <table aria-label="Attachments">
        <thead>
          <tr>
            <th scope="col">File name</th>
            <th scope="col">Type</th>
            <th scope="col">Size</th>
          </tr>
        </thead>
        <tbody>
          {attachments.map((a) => (
            <tr key={a.id}>
              <td>{a.fileName}</td>
              <td>{a.contentType}</td>
              <td>{`${a.sizeBytes} bytes`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// AB#PAM-18, Notes tab: one note of the request (author, time and text), as the notes list shows it.
export interface PaymentRequestNote {
  createdBy: string;
  createdAt: string;
  text: string;
}

// AB#PAM-18, Notes tab and Request Information: the notes icon with the centered empty text, shared by both cards.
function NotesEmptyState() {
  return (
    <div style={{ textAlign: 'center' }}>
      <svg aria-hidden="true" focusable="false" width="32" height="32" viewBox="0 0 16 16" data-icon="notes" style={{ display: 'block', margin: '8px auto' }}>
        <rect x="2" y="1" width="12" height="14" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
        <line x1="5" y1="5" x2="11" y2="5" stroke="currentColor" strokeWidth="1.2" />
        <line x1="5" y1="8" x2="11" y2="8" stroke="currentColor" strokeWidth="1.2" />
        <line x1="5" y1="11" x2="9" y2="11" stroke="currentColor" strokeWidth="1.2" />
      </svg>
      <p>No notes to display</p>
    </div>
  );
}

// AB#PAM-18, Notes tab criterion 2: newest first (the order of the stored times; unreadable times sort last).
export function notesNewestFirst(notes: readonly PaymentRequestNote[]): PaymentRequestNote[] {
  const time = (n: PaymentRequestNote) => {
    const t = Date.parse(n.createdAt);
    return Number.isNaN(t) ? 0 : t;
  };
  return [...notes].sort((a, b) => time(b) - time(a));
}

// The notes, newest first with author, date and plain text (stored HTML is never drawn), or the empty state. Shared by the Notes tab
// and the Notes card.
function NotesList({ notes }: { notes: readonly PaymentRequestNote[] }) {
  if (notes.length === 0) return <NotesEmptyState />;
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0 }} aria-label="Notes">
      {notesNewestFirst(notes).map((n, i) => (
        <li key={`${n.createdAt}-${i}`} style={{ borderBottom: '1px solid var(--border, #dfe1e2)', padding: '8px 0' }}>
          <p style={{ margin: '0 0 4px' }}>
            <strong>{shown(n.createdBy)}</strong>{' '}
            <span>{shown(formatEtDateTime(n.createdAt))}</span>
          </p>
          <div style={{ whiteSpace: 'pre-wrap' }}>{htmlToPlainText(n.text)}</div>
        </li>
      ))}
    </ul>
  );
}

// AB#PAM-18, History criterion 4: the first event of the request is shown as "Request Created".
export function historyEventLabel(e: EventLogEntry, index: number): string {
  return index === 0 && String(e.eventType).trim().toLowerCase() === 'request is added' ? 'Request Created' : e.eventType;
}

export function PaymentRequestDetail({
  row, grants, tab, emails, selectedEmail, events, status, requestedAmount, ownerEmails, originalEmail,
  requestReason = '', otherDetail = '', nowMs, returnOfFundsResponse = '',
  decisionUser = '', decisionAt = '', rejectionReason = '', cancellationReason = '', attachments = [],
  financialLines = [], notes = [],
}: {
  row: PaymentQueueRow;
  grants: PaymentRequestGrantLine[];
  tab: DetailTab;
  emails: PaymentRequestEmail[];
  selectedEmail?: PaymentRequestEmail;
  events: EventLogEntry[];
  // Stored workflow values (empty when the request has no workflow record yet).
  status: string;
  requestedAmount: string;
  // Routed owner emails; when none are stored, the GMS and GMO assignment emails of the grants.
  ownerEmails: string[];
  // ST-012 criterion 3: request reason and other detail from the intake details.
  // AB#ST-030, criterion 2: bank account numbers (subaccount, payee account) are not shown on any PAM page.
  requestReason?: string;
  otherDetail?: string;
  // The PMS email as received (ST-012 criterion 3).
  originalEmail?: PaymentRequestEmail;
  // ST-013: current time for the Overdue rule (defaults to now).
  nowMs?: number;
  // AB#ST-020, criterion 7: the Response to Request stored with the Return of Funds ('' when none).
  returnOfFundsResponse?: string;
  // AB#ST-016, criterion 3 (BAN-05): the user and time stored with the decision ('' when none).
  decisionUser?: string;
  decisionAt?: string;
  // AB#ST-018, criterion 4 (BAN-06): the Reason for Rejection stored with the rejection ('' when none).
  rejectionReason?: string;
  // AB#ST-019, criterion 3 (BAN-07): the Reason for Cancellation stored with the cancellation ('' when none).
  cancellationReason?: string;
  // AB#PAM-10, criterion 4: the attachments of the request ([] when none).
  attachments?: PaymentRequestAttachment[];
  // AB#PAM-14, G-PRD-17 (AC3-AC5): the PMS financial lines of the document numbers the request is routed to ([] when none).
  financialLines?: PmsFinancialLine[];
  // AB#PAM-18, Notes tab: the notes of the request ([] when none); shown newest first.
  notes?: PaymentRequestNote[];
}) {
  const base = `/payment-requests/${row.id}`;
  // AB#ST-025, criterion 1-5 (FR-MPA-15): alerts of the request, shown in the banner and on its related grant.
  const owners = ownerEmails.length > 0 ? ownerEmails : [...new Set(grants.flatMap((g) => g.ownerEmails))];
  const { currentIndex, cancelled } = trackerPosition(status, row.decision);
  // AB#PAM-15, G-PRD-19 (AC1-AC3): the right column depends on the routing state. Not routed = status "Needs Routing".
  // Assumption: every other status counts as routed.
  const isRouted = status.trim().toLowerCase() !== 'needs routing';
  const nowValue = nowMs ?? Date.now();
  const actions = requestActions({
    status,
    decision: row.decision,
    requestReason,
    dueAt: row.dueDate,
    nowMs: nowValue,
  });
  return (
    <main>
      {/* AB#PAM-14, G-PRD-01 (AC1): the title is the Request ID only, in bold (h1). */}
      <h1>{row.requestNumber}</h1>
      {/* AB#PAM-14, G-PRD-02 (AC2): order is title, then the tabs (left) and actions (right) on one row, then the banners,
          then the two columns. */}
      {/* AB#PAM-12, U-07 criterion 2: the page tabs and, on the same row at the top right, the action buttons. */}
      <div style={{ display: 'flex', flexWrap: 'nowrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '12px' }}>
        {/* AB#PAM-14, U-01 G-CON-03 (AC3): the tab nav takes the free width so the 1px rule under it runs across the row. */}
        <nav className="view-tabs" aria-label="Payment request sections" style={{ flex: '1 1 auto', minWidth: 0 }}>
          {DETAIL_TABS.map((t) => (
            <a
              key={t.key}
              href={`${base}?tab=${t.key}`}
              className={t.key === tab ? 'active' : undefined}
              aria-current={t.key === tab ? 'page' : undefined}
            >
              {t.label}
            </a>
          ))}
        </nav>
        {/* ST-013 (FR-MPA-05): buttons for the state of the request. Cancel is rendered last (right-most). */}
        {actions.length > 0 && (
          // AB#ST-013, criterion 6 / AB#PAM-12, U-07 criterion 1: one flex row of buttons at the top right; Cancel is last (right-most).
          <div
            role="group"
            aria-label="Request actions"
            id="pr-actions"
            style={{ display: 'flex', flexWrap: 'nowrap', alignItems: 'center', justifyContent: 'flex-end', gap: '0.5rem', marginLeft: 'auto' }}
          >
            {actions.map((a) =>
              a === 'Approve' ? (
                // AB#ST-016, criteria 1-3 (FR-MPA-08, POP-01): opens the Approve flow (server-rendered).
                <a key={a} role="button" href={`/payment-requests/${row.requestNumber}/approve`}>
                  {a}
                </a>
              ) : a === 'Reject' ? (
                // AB#ST-018, criteria 1-3 (FR-MPA-09, POP-02): opens the Reject flow (server-rendered).
                <a key={a} role="button" href={`/payment-requests/${row.requestNumber}/reject`}>
                  {a}
                </a>
              ) : a === 'Confirm Return of Funds' ? (
                // AB#ST-020, criterion 1: opens the Confirm Return of Funds pop-ups (server-rendered).
                // AB#PAM-14, U-01 G-PRD-05 (AC7): the tooltip of this action.
                <a
                  key={a}
                  role="button"
                  href={`/payment-requests/${row.requestNumber}/confirm-return-of-funds`}
                  title="Confirm Return of Funds - Process a Return of Funds"
                >
                  {a}
                </a>
              ) : a === 'Update Routing' ? (
                // AB#ST-015, POP-06: opens the Update Routing Info pop-up (server-rendered).
                <a key={a} role="button" href={`/payment-requests/${row.requestNumber}/update-routing`}>
                  {a}
                </a>
              ) : a === 'Update Request' ? (
                // AB#ST-014, POP-08: opens the Update Request pop-up (server-rendered).
                <a key={a} role="button" href={`/payment-requests/${row.requestNumber}/update-request`}>
                  {a}
                </a>
              ) : a === 'Cancel' ? (
                // AB#ST-019, criteria 1-3 (FR-MPA-10, POP-03): opens the Confirm Cancellation pop-up (server-rendered).
                // Cancel is rendered last (right-most).
                <a key={a} role="button" href={`/payment-requests/${row.requestNumber}/cancel`}>
                  {a}
                </a>
              ) : (
                <button key={a} type="button">
                  {a}
                </button>
              )
            )}
          </div>
        )}
      </div>
      {/* FR-MPA-12: banners at the top of the page, full width, below the tabs and actions row. */}
      <section aria-label="Banners" id="pr-banners">
        {/* AB#PAM-15, G-PRD-10 (AC1): no alert cards on the page; the banners below are the only state display.
            AB#ST-021, criteria 1-4 (BAN-01 to BAN-04): routing and due / overdue banners of an undecided request. */}
        {statusBanners({ status, decision: row.decision, dueAt: row.dueDate }, new Date(nowValue)).map((b) => (
          <Banner key={b.text} kind={STATUS_BANNER_KIND[b.tone]} className={`status-banner status-banner-${b.tone}`}>
            <p>{b.text}</p>
          </Banner>
        ))}
        {/* AB#ST-020, criterion 7 (BAN-08, BR-MPA-27) / AB#PAM-14, G-PRD-11 (AC5): green success banner for Return of Funds:
            bold title, the Note with the chosen response, By the user and On the date; reopen adds the GrantSolutions reminder. */}
        {status.trim().toLowerCase() === 'return of funds' && (
          <Banner kind="success" className="return-of-funds-banner">
            <p><strong>{RETURN_OF_FUNDS_BANNER_TITLE}</strong></p>
            <p>{`Note: ${shown(returnOfFundsResponse)}`}</p>
            <p>{`By: ${shown(decisionUser)}`}</p>
            <p>{`On: ${shown(formatEtDate(decisionAt))}`}</p>
          </Banner>
        )}
        {/* AB#ST-016, criterion 3 (BAN-05): green banner once the request is Approved. */}
        {status.trim().toLowerCase() === 'approved' && (
          <Banner kind="success" className="approved-banner">
            <p>
              <strong>
                {`Payment Request Approved By: ${shown(decisionUser)} On: ${shown(formatEtDate(decisionAt))}`}
              </strong>
            </p>
          </Banner>
        )}
        {/* AB#ST-018, criterion 4 (BAN-06, BR-MPA-23): red banner once the request is Rejected, with the reason. */}
        {status.trim().toLowerCase() === 'rejected' && (
          <Banner kind="error" className="rejected-banner">
            <p>
              <strong>
                {`Payment Request Rejected By: ${shown(decisionUser)} On: ${shown(formatEtDate(decisionAt))}`}
              </strong>
            </p>
            <p>{`Reason for Rejection: ${shown(rejectionReason)}`}</p>
          </Banner>
        )}
        {/* AB#ST-019, criterion 3 (BAN-07, BR-MPA-23): warning banner once the request is Cancelled, with the reason.
            Assumption: the story gives no Cancelled colour, so the warning style is used. */}
        {status.trim().toLowerCase() === 'cancelled' && (
          <Banner kind="warning" className="cancelled-banner">
            <p>
              <strong>
                {`Payment Request Cancelled By: ${shown(decisionUser)} On: ${shown(formatEtDate(decisionAt))}`}
              </strong>
            </p>
            <p>{`Note: ${shown(cancellationReason)}`}</p>
          </Banner>
        )}
      </section>
      {/* AB#PAM-12, U-07 criterion 3: left column (Status Tracker, Request Summary, Original Email); Notes card on the right. */}
      <div className="pr-layout" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: '12px' }}>
      <div className="pr-main" style={{ flex: '1 1 360px', minWidth: 0 }}>
      {/* AB#PAM-14, G-PRD-12 (AC6-AC8): card titled Status Tracker; four circles on one line joined by a line.
          AB#PAM-18, AC3: only on Request Information; Emails, Notes and History use the full width. */}
      {tab === 'info' && (
      <nav className="card" aria-labelledby="pr-tracker-title" id="pr-tracker">
        <h2 id="pr-tracker-title">Status Tracker</h2>
        <ol className="tracker">
          {trackerStates(
            currentIndex,
            cancelled,
            status.trim().toLowerCase() === 'needs routing',
            !cancelled && currentIndex === 3,
            status.trim().toLowerCase() === 'return of funds'
          ).map((s) => (
            <li
              key={s.label}
              className={`tracker-step tracker-${s.state}`}
              aria-current={s.state === 'current' ? 'step' : undefined}
            >
              <span className="tracker-circle" aria-hidden="true">
                <TrackerMarker state={s.state} />
              </span>
              <span className="tracker-label">{s.label}</span>
            </li>
          ))}
        </ol>
      </nav>
      )}

      {tab === 'info' && (
        <>
          {/* AB#PAM-14, G-PRD-14 (AC1): card "Request Summary", one row of Received Date, Due Date, Request Reason and
              Requested Amount. AB#PAM-15, G-PRD-10 (AC3): no Status field; Other Detail only when the reason is Other. */}
          <section className="card" aria-labelledby="pr-summary">
            <h2 id="pr-summary">Request Summary</h2>
            {/* AB#PAM-14, G-PRD-14 (AC1): the four fields stay on one row (no wrapping). */}
            <dl style={CARD_ROW_STYLE}>
              <div>
                <dt>Received Date</dt>
                <dd>{shown(formatEtDateTime(row.receivedDate))}</dd>
              </div>
              <div>
                <dt>Due Date</dt>
                <dd>{shown(formatEtDateTime(row.dueDate))}</dd>
              </div>
              <div>
                <dt>Request Reason</dt>
                <dd>{shown(requestReason)}</dd>
              </div>
              <div>
                <dt>Requested Amount</dt>
                <dd>{shown(formatAmountValue(requestedAmount))}</dd>
              </div>
            </dl>
            {requestReason.trim().toLowerCase() === 'other' && (
              <dl style={CARD_ROW_STYLE}>
                <div>
                  <dt>Other Detail</dt>
                  <dd>{shown(otherDetail)}</dd>
                </div>
              </dl>
            )}
          </section>

          {/* AB#PAM-14, G-PRD-17 (AC3-AC5): card "Financial Summary", shown only when the request is routed to a grant.
              Row 1: Budget Period, PMS Status, CAN (one per line), Remaining Amount. Row 2: Authorized, Charged, Disbursed,
              Expired. Currency is US dollars (e.g. $84,784,693.00).
              AB#PAM-15, G-PRD-19 (AC2): not shown when the request is not routed. */}
          {isRouted && grants.length > 0 && (
            <section className="card" aria-labelledby="pr-financial">
              <h2 id="pr-financial">Financial Summary</h2>
              {/* AB#R-67, criterion 3: one block per grant, headed by its FAIN. */}
              {grants.map((g) => {
                const block = financialGrantBlock(financialLines.filter((l) => l.documentNumber === g.documentNumber));
                return (
                  <div key={g.grantId} className="financial-grant-block">
                    <h3>{shown(g.fain)}</h3>
                    {/* AB#R-67, criterion 1: row 1 stays on one line. */}
                    <dl style={CARD_ROW_STYLE}>
                      <FinancialField label="Budget Period" values={block.budgetPeriod} />
                      <FinancialField label="PMS Status" values={block.pmsStatus} />
                      <FinancialField label="CAN(s)" values={[block.can]} />
                      <FinancialField label="Remaining Amount" values={[block.remaining]} />
                    </dl>
                    {/* AB#R-67, criterion 1: row 2 stays on one line. */}
                    <dl style={CARD_ROW_STYLE}>
                      <FinancialField label="Authorized Amount" values={[block.authorized]} />
                      <FinancialField label="Charged Amount" values={[block.charged]} />
                      <FinancialField label="Disbursed Amount" values={[block.disbursed]} />
                      <FinancialField label="Expired Amount" values={[block.expired]} />
                    </dl>
                  </div>
                );
              })}
            </section>
          )}

          {/* AB#PAM-14, G-PRD-18 (AC6-AC7): card "Original Email Request"; bold inline labels, then "Body:" and the body as sent. */}
          {/* AB#PAM-15, G-PRD-18 (AC3): long links and text wrap inside the card. */}
          <section className="card" aria-labelledby="pr-original" style={{ overflowWrap: 'anywhere', minWidth: 0 }}>
            <h2 id="pr-original">Original Email Request</h2>
            {originalEmail ? (
              <>
                {/* AB#PAM-14, G-PRD-18 (AC6): bold inline labels; each value is plain text on the same line. */}
                <p><strong>From:</strong> {shown(fromText(originalEmail))}</p>
                {/* AB#PAM-12, U-07 criterion 4: the date of the original email is labelled Sent and shows the Eastern zone name. */}
                <p><strong>Sent:</strong> {shown(formatSentDateTime(originalEmail.sentAt))}</p>
                <p><strong>To:</strong> {shown(addressListText(originalEmail.toAddresses))}</p>
                {/* AB#PAM-14, G-PRD-16 (AC2): an empty CC shows nothing after "CC:". */}
                <p><strong>CC:</strong> {addressListText(originalEmail.ccAddresses)}</p>
                <p><strong>Subject:</strong> {shown(originalEmail.subject)}</p>
                {/* AB#PAM-14, G-PRD-18 (AC7): bold "Body:" then the body as sent. */}
                <p><strong>Body:</strong></p>
                <div className="email-body" style={{ whiteSpace: 'pre-wrap' }}>{originalEmail.body}</div>
              </>
            ) : (
              <p>{EMPTY_VALUE}</p>
            )}
          </section>

          {/* AB#PAM-10, criterion 4; AB#PAM-15, G-PRD-10 (AC4): attachments card, shown only when there are attachments. */}
          {attachments.length > 0 && (
            <section className="card" aria-labelledby="pr-attachments">
              <h2 id="pr-attachments">Attachments</h2>
              <PaymentRequestAttachmentList attachments={attachments} />
            </section>
          )}
        </>
      )}

      {tab === 'emails' && (
        <section aria-labelledby="pr-emails">
          <h2 id="pr-emails">Emails</h2>
          {emails.length === 0 ? (
            <p>No emails found.</p>
          ) : (
            <div className="table-scroll">
              <table aria-label="Emails">
                <thead>
                  <tr>
                    <th scope="col">Date and Time</th>
                    <th scope="col">Direction</th>
                    <th scope="col">Status</th>
                    <th scope="col">Subject</th>
                    <th scope="col">From</th>
                    <th scope="col">To</th>
                    <th scope="col">View</th>
                  </tr>
                </thead>
                <tbody>
                  {emails.map((e) => (
                    <tr key={e.key}>
                      <td>{formatEtDateTime(e.sentAt)}</td>
                      <td>{e.direction}</td>
                      <td><EmailStatusTag status={e.status} /></td>
                      <td>{e.subject}</td>
                      <td><FromLink e={e} /></td>
                      <td><EmailLinks value={e.toAddresses} /></td>
                      <td>
                        <a href={`${base}?tab=emails&email=${encodeURIComponent(e.key)}`}>
                          View<span className="visually-hidden"> email {e.subject}</span>
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {/* AB#PAM-10, criterion 4; AB#PAM-15, G-PRD-10 (AC4): attachments of the request, also on the Emails tab, only when there are some. */}
          {attachments.length > 0 && (
            <section className="card" aria-labelledby="pr-emails-attachments">
              <h3 id="pr-emails-attachments">Attachments</h3>
              <PaymentRequestAttachmentList attachments={attachments} />
            </section>
          )}
          {selectedEmail && (
            <section aria-labelledby="pr-email-view">
              <h3 id="pr-email-view">{selectedEmail.subject}</h3>
              <dl>
                <dt>Direction</dt>
                <dd>{selectedEmail.direction}</dd>
                <dt>Date and Time</dt>
                <dd>{formatEtDateTime(selectedEmail.sentAt)}</dd>
                <dt>From</dt>
                <dd><FromLink e={selectedEmail} /></dd>
                <dt>To</dt>
                <dd><EmailLinks value={selectedEmail.toAddresses} /></dd>
                <dt>Cc</dt>
                <dd><EmailLinks value={selectedEmail.ccAddresses} fallback={NOT_AVAILABLE} /></dd>
                {selectedEmail.templateType !== '' && (
                  <>
                    <dt>Template</dt>
                    <dd>{selectedEmail.templateType}</dd>
                  </>
                )}
              </dl>
              <div className="email-body" style={{ whiteSpace: 'pre-wrap' }}>{selectedEmail.body}</div>
            </section>
          )}
        </section>
      )}

      {/* AB#PAM-18, Notes tab (criteria 1-2): one card, full width; newest first with author, date and text.
          With no notes: the notes icon and "No notes to display". */}
      {tab === 'notes' && (
        <section className="card" aria-labelledby="pr-notes-tab">
          <h2 id="pr-notes-tab">Notes</h2>
          <NotesList notes={notes} />
        </section>
      )}

      {tab === 'history' && (
        <section aria-labelledby="pr-history">
          <h2 id="pr-history">History</h2>
          {events.length === 0 ? (
            <p>No history events.</p>
          ) : (
            <div className="table-scroll">
              <table aria-label="History">
                <thead>
                  <tr>
                    <th scope="col">Date and Time</th>
                    <th scope="col">User</th>
                    <th scope="col">Event</th>
                    <th scope="col">Field</th>
                    <th scope="col">Old Value</th>
                    <th scope="col">New Value</th>
                    <th scope="col">Comment</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((e, i) => (
                    <tr key={`${e.createdAt}-${i}`}>
                      <td>{formatEtDateTime(e.createdAt)}</td>
                      <td>{e.user}</td>
                      <td>{historyEventLabel(e, i)}</td>
                      <td>{e.field ?? ''}</td>
                      <td>{historyValue(e, e.oldValue)}</td>
                      <td>{historyValue(e, e.newValue)}</td>
                      <td>{historyComment(e)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      </div>
      {/* AB#PAM-12, U-07 criterion 3: right column. AB#PAM-15, G-PRD-19 (AC1-AC3): by routing state.
          Not routed: only the Notes card. Routed: Owner(s) card, then Grant Summary; no Notes card. */}
      {/* AB#PAM-18, AC3: the right column is on Request Information only. */}
      {tab === 'info' && (
      <aside aria-label={isRouted ? 'Owners and grant summary' : 'Notes'} className="pr-side" style={{ flex: '0 0 26%', minWidth: '280px' }}>
        {isRouted ? (
          <>
            {/* AB#PAM-15, G-PRD-20 (AC4): card "Payment Request Owner(s)"; bold label "Owner(s)", one plain-text email per line. */}
            <section className="card" aria-labelledby="pr-owners">
              <h2 id="pr-owners">Payment Request Owner(s)</h2>
              <p><strong>Owner(s)</strong></p>
              {owners.length === 0 ? (
                <p>No owners assigned.</p>
              ) : (
                owners.map((e) => <div key={e}>{e}</div>)
              )}
            </section>

            <section className="card" aria-labelledby="pr-grant">
              <h2 id="pr-grant">Grant Summary</h2>
              {/* AB#PAM-15, G-PRD-21 (AC1-AC3): vertical label/value list per grant, in the Appian order. */}
              {grants.map((g) => (
                <dl key={g.grantId} className="grant-summary-list">
                  {/* AB#ST-003, criterion 1: FAIN opens Grant Detail. */}
                  <div>
                    <dt>FAIN</dt>
                    <dd><ShownLink href={grantDetailHref(g.grantId)} value={g.fain} /></dd>
                  </div>
                  <div>
                    <dt>Current Document Number</dt>
                    <dd>{shown(g.documentNumber)}</dd>
                  </div>
                  <div>
                    <dt>Current PMS Budget Period</dt>
                    <dd>{shown(formatPeriod(g.budgetStart, g.budgetEnd))}</dd>
                  </div>
                  <div>
                    <dt>Overall Project Period</dt>
                    <dd>{shown(formatPeriod(g.projectPeriodStart, g.projectPeriodEnd))}</dd>
                  </div>
                  {/* AB#ST-003, criterion 2 (FR-GEN-09): the Grant Program opens the record of that value. */}
                  <div>
                    <dt>Grant Program</dt>
                    <dd><ShownLink href={grantProgramHref(g.grantProgram ?? '')} value={g.grantProgram} /></dd>
                  </div>
                  <div>
                    <dt>Grant Type</dt>
                    <dd>{shown(grantTypeLabel(g.fundingType))}</dd>
                  </div>
                  <div>
                    <dt>GMM/MGM</dt>
                    <dd>{shown(g.gsModule)}</dd>
                  </div>
                  <div>
                    <dt>OGM Portfolio</dt>
                    <dd>{shown(g.portfolio)}</dd>
                  </div>
                  <div>
                    <dt>ACF Program Office</dt>
                    <dd>{shown(g.programOffice)}</dd>
                  </div>
                  {/* Assumption: the grant line has no region; the request's region (the first grant's) is shown. */}
                  <div>
                    <dt>ACF Region</dt>
                    <dd>{shown(row.region)}</dd>
                  </div>
                  {/* AB#R-67, criterion 2: Recipient opens the Recipient Detail of that recipient. */}
                  <div>
                    <dt>Recipient</dt>
                    <dd><ShownLink href={recipientDetailHref(g.recipient ?? '')} value={g.recipient} /></dd>
                  </div>
                </dl>
              ))}
            </section>
          </>
        ) : (
          /* AB#PAM-15, G-PRD-19 (AC1): card "Notes": the notes, or a notes icon and the centered empty text. */
          <section className="card" aria-labelledby="pr-notes">
            <h2 id="pr-notes">Notes</h2>
            <NotesList notes={notes} />
          </section>
        )}
      </aside>
      )}
      </div>
    </main>
  );
}
