import type { EventLogEntry, PaymentQueueRow, PaymentRequestEmail, PaymentRequestGrantLine } from './contactStore';
import { formatEtDateTime, sortAlertsByDisplayOrder } from './PaymentRequestsQueue';
import {
  displayRequestStatus,
  isDecidedRequest,
  paymentRequestAlertList,
  RETURN_OF_FUNDS_ACTION_REQUIRED_TEXT,
  RETURN_OF_FUNDS_BANNER_TITLE,
  RETURN_OF_FUNDS_REOPEN_OPTION,
  statusBanners,
} from './paymentRequestAlerts';
import type { StatusBannerTone } from './paymentRequestAlerts';
import { EmailLink, EmailLinks } from './EmailLink';
import { ValueLink, grantDetailHref, grantProgramHref, recipientDetailHref } from './RecordLinks';
import type { PaymentRequestAttachment } from './mpaIntake';

// AB#PAM-12, U-07 criterion 3: banner colours from 00-shared.md (alert palette: background / text) and the card spacing
// (12px padding, 12px gap). Used by every banner on the detail page.
const BANNER_COLORS = {
  yellow: { background: '#FAF3D1', text: '#7A591A' },
  blue: { background: '#E7F6F8', text: '#2E6276' },
  red: { background: '#F4E3DB', text: '#B50909' },
  green: { background: '#ECF3EC', text: '#005C0F' },
} as const;
type BannerColor = keyof typeof BANNER_COLORS;
const bannerStyle = (c: BannerColor) => ({
  background: BANNER_COLORS[c].background,
  color: BANNER_COLORS[c].text,
  borderLeft: `4px solid ${BANNER_COLORS[c].text}`,
  padding: '12px',
  marginBottom: '12px',
});

// AB#ST-021 (FR-MPA-12, BAN-01 to BAN-04): status banners (yellow, blue, red).
const STATUS_BANNER_STYLE: Record<StatusBannerTone, ReturnType<typeof bannerStyle>> = {
  yellow: bannerStyle('yellow'),
  blue: bannerStyle('blue'),
  red: bannerStyle('red'),
};

// AB#ST-004, criterion 2 (BR-ALR-03, detail-page alert cards): background, icon and icon colour per card.
interface AlertCardStyle {
  background: string;
  icon: 'info-circle' | 'exclamation-triangle' | 'exclamation-circle';
  iconColor: string;
}
const CARD_INFO: AlertCardStyle = { background: '#EAF6F8', icon: 'info-circle', iconColor: '#336A90' };
const CARD_WARNING: AlertCardStyle = { background: '#FFFBF4', icon: 'exclamation-triangle', iconColor: '#FFA800' };
const CARD_ERROR: AlertCardStyle = { background: '#FFF5F5', icon: 'exclamation-circle', iconColor: '#DE0037' };
const CARD_SUCCESS: AlertCardStyle = { background: '#ECF3EC', icon: 'info-circle', iconColor: '#005C0F' };
const CARD_NEUTRAL: AlertCardStyle = { background: '#E9E9E9', icon: 'info-circle', iconColor: '#555555' };
const CARD_CLOSEOUT_PAST_DUE: AlertCardStyle = { background: '#FFF5F5', icon: 'exclamation-triangle', iconColor: '#DE0037' };
const ALERT_CARD_STYLE: ReadonlyMap<string, AlertCardStyle> = new Map<string, AlertCardStyle>([
  ...['SF-425 Delinquent', 'SF-425 Review', 'UEI Exp 30 Days', 'No Drawdown 180+ Days', 'PmtReq Pending', 'PmtReq Due Soon']
    .map((n): [string, AlertCardStyle] => [n, CARD_WARNING]),
  ...['SF-425 Delinquent 14+ Days', 'SF-425 Review 14+ Days', 'UEI Expired', 'PmtReq Overdue'].map((n): [string, AlertCardStyle] => [n, CARD_ERROR]),
  ['Closeout Ready', CARD_SUCCESS],
  ...['Closeout Period', 'UEI Exp 120 Days', 'No Drawdown 90 Days'].map((n): [string, AlertCardStyle] => [n, CARD_NEUTRAL]),
  ['Closeout Past Due', CARD_CLOSEOUT_PAST_DUE],
]);
// AB#ST-004, criterion 2 (BR-ALR-03): alerts not listed use the info (blue) default card.
const alertCardStyle = (alert: string): AlertCardStyle => ALERT_CARD_STYLE.get(alert) ?? CARD_INFO;

// AB#ST-004, criterion 3: the full alert names used on detail-page cards (grids use the short names).
// Assumption: only the two examples in the story are given; the other names follow the same pattern.
const ALERT_FULL_NAME: ReadonlyMap<string, string> = new Map([
  ['PmtReq Needs Routing', 'Payment Request Needs Routing'],
  ['PmtReq Overdue', 'Payment Request Overdue'],
  ['PmtReq Due Soon', 'Payment Request Due Soon'],
  ['PmtReq Pending', 'Payment Request Pending'],
  ['UEI Exp 30 Days', 'UEI Expiring in 30 Days'],
  ['UEI Exp 60 Days', 'UEI Expiring in 60 Days'],
  ['UEI Exp 120 Days', 'UEI Expiring in 120 Days'],
]);
const alertFullName = (alert: string): string => ALERT_FULL_NAME.get(alert) ?? alert;

const ALERT_CARD_ICON: Record<AlertCardStyle['icon'], string> = {
  'info-circle': 'ⓘ',
  'exclamation-triangle': '⚠',
  'exclamation-circle': '❗',
};

// AB#ST-004, criteria 2-3 (BR-ALR-01, BR-ALR-03): one alert card per alert, in display order, with its full name.
export function AlertCards({ alerts }: { alerts: readonly string[] }) {
  return (
    <>
      {sortAlertsByDisplayOrder(alerts).map((a, i) => {
        const s = alertCardStyle(a);
        return (
          <div
            key={`${i}-${a}`}
            className="alert-card"
            style={{
              background: s.background,
              borderLeft: `4px solid ${s.iconColor}`,
              padding: '0.5rem 0.75rem',
              marginBottom: '0.5rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <span aria-hidden="true" data-icon={s.icon} style={{ color: s.iconColor }}>{ALERT_CARD_ICON[s.icon]}</span>
            <span>{alertFullName(a)}</span>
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

export function PaymentRequestAlertCards({ items }: { items: readonly PaymentRequestAlertCardItem[] }) {
  if (items.length > PAYMENT_REQUEST_ALERT_CARD_LIMIT) {
    const s = alertCardStyle(items[0]?.alert ?? '');
    return (
      <div
        className="alert-card"
        style={{
          background: s.background,
          borderLeft: `4px solid ${s.iconColor}`,
          padding: '0.5rem 0.75rem',
          marginBottom: '0.5rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
        }}
      >
        <span aria-hidden="true" data-icon={s.icon} style={{ color: s.iconColor }}>{ALERT_CARD_ICON[s.icon]}</span>
        <span>
          {items.length} Payment Request alerts <a href="/payment-requests">View Payment Requests</a>
        </span>
      </div>
    );
  }
  return (
    <>
      {items.map((item) => {
        const s = alertCardStyle(item.alert);
        return (
          <div
            key={`${item.requestId}-${item.alert}`}
            className="alert-card"
            style={{
              background: s.background,
              borderLeft: `4px solid ${s.iconColor}`,
              padding: '0.5rem 0.75rem',
              marginBottom: '0.5rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <span aria-hidden="true" data-icon={s.icon} style={{ color: s.iconColor }}>{ALERT_CARD_ICON[s.icon]}</span>
            <span>
              {alertFullName(item.alert)} Request ID: <a href={item.href}>{item.requestId}</a>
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
export const TRACKER_STEPS = ['Request Received', 'Needs Routing / Routed', 'In Review', 'Decision'] as const;
export type TrackerState = 'completed' | 'current' | 'later';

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

export function trackerStates(
  currentIndex: number,
  cancelled: boolean
): { label: string; state: TrackerState }[] {
  if (cancelled) {
    return [...TRACKER_STEPS.map((label) => ({ label, state: 'later' as TrackerState })), { label: 'Cancelled', state: 'current' }];
  }
  return TRACKER_STEPS.map((label, i) => ({
    label,
    state: i < currentIndex ? 'completed' : i === currentIndex ? 'current' : 'later',
  }));
}

// ST-012 AC5: amounts are shown as currency. A value is an amount when the changed field is an amount field.
// AB#ST-012, criterion 5: "1500", "1,500" and "$1,500.00" are all amounts; other values are shown unchanged.
export function formatAmountValue(value: string): string {
  const t = value.trim().replace(/^\$/, '').replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return value;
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
  // AB#ST-020, criterion 1: an empty Request Reason also offers Confirm Return of Funds, so the Update Request form
  // (with "A value is required") is reachable. AB#ST-016, criterion 1: Approve is offered too; its flow opens the
  // Update Request form first when the Request Reason or Requested Amount is empty. Reject needs the reason (BR-MPA-22).
  const reason = s.requestReason.trim().toLowerCase();
  // AB#ST-018, criterion 1 (BR-MPA-22): Reject is offered with an empty reason too; its flow opens the Update Request form first.
  if (reason === '') {
    return ['Approve', 'Reject', 'Confirm Return of Funds', 'Update Routing', 'Update Request', 'Cancel'];
  }
  if (reason === 'return of funds') {
    return ['Confirm Return of Funds', 'Update Routing', 'Update Request', 'Cancel'];
  }
  // AC2: Open / In Review with any other reason.
  return ['Approve', 'Reject', 'Update Routing', 'Update Request', 'Cancel'];
}

const NOT_AVAILABLE = 'Not available';
const shown = (v: string): string => (v.trim() === '' ? NOT_AVAILABLE : v);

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
// formatEtDateTime gives "... ET"; the zone name is taken from the same instant.
export function formatSentDateTime(value: string): string {
  const base = formatEtDateTime(value);
  if (base === '') return '';
  const t = Date.parse(value.trim());
  const zone = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'short' })
    .formatToParts(new Date(t))
    .find((p) => p.type === 'timeZoneName')?.value ?? 'ET';
  return base.replace(/ ET$/, ` ${zone}`);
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

export function PaymentRequestDetail({
  row, grants, tab, emails, selectedEmail, events, status, requestedAmount, ownerEmails, originalEmail,
  requestReason = '', otherDetail = '', nowMs, returnOfFundsResponse = '',
  decisionUser = '', decisionAt = '', rejectionReason = '', cancellationReason = '', attachments = [],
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
}) {
  const base = `/payment-requests/${row.id}`;
  // AB#ST-025, criterion 1-5 (FR-MPA-15): alerts of the request, shown in the banner and on its related grant.
  const alerts = paymentRequestAlertList(row);
  const owners = ownerEmails.length > 0 ? ownerEmails : [...new Set(grants.flatMap((g) => g.ownerEmails))];
  const { currentIndex, cancelled } = trackerPosition(status, row.decision);
  const nowValue = nowMs ?? Date.now();
  const actions = requestActions({
    status,
    decision: row.decision,
    requestReason,
    dueAt: row.dueDate,
    nowMs: nowValue,
  });
  // AB#ST-029, criterion 4: Open is shown as In Progress; Overdue and Due Soon are calculated from the due time.
  const shownStatus = displayRequestStatus({ status, decision: row.decision, dueAt: row.dueDate }, new Date(nowValue));
  return (
    <main>
      <h1>{`Payment Request ${row.requestNumber}`}</h1>
      {/* FR-MPA-12: banners at the top of the page. */}
      <section aria-label="Banners" id="pr-banners">
        {/* AB#ST-004, criteria 2-3: alert cards in display order, with full names. */}
        {alerts.length > 0 && (
          <div role="status" id="pr-alerts">
            <AlertCards alerts={alerts} />
          </div>
        )}
        {/* AB#ST-021, criteria 1-4 (BAN-01 to BAN-04): routing and due / overdue banners of an undecided request. */}
        {statusBanners({ status, decision: row.decision, dueAt: row.dueDate }, new Date(nowValue)).map((b) => (
          <div
            key={b.text}
            role="status"
            className={`status-banner status-banner-${b.tone}`}
            style={STATUS_BANNER_STYLE[b.tone]}
          >
            <p>{b.text}</p>
          </div>
        ))}
        {/* AB#ST-020, criterion 7 (BAN-08, BR-MPA-27): blue banner for Return of Funds; reopen adds the GrantSolutions reminder. */}
        {status.trim().toLowerCase() === 'return of funds' && (
          <div
            role="status"
            className="return-of-funds-banner"
            style={bannerStyle('blue')}
          >
            <p><strong>{RETURN_OF_FUNDS_BANNER_TITLE}</strong></p>
            {returnOfFundsResponse !== '' && <p>{returnOfFundsResponse}</p>}
            {returnOfFundsResponse === RETURN_OF_FUNDS_REOPEN_OPTION && <p>{RETURN_OF_FUNDS_ACTION_REQUIRED_TEXT}</p>}
          </div>
        )}
        {/* AB#ST-016, criterion 3 (BAN-05): green banner once the request is Approved. */}
        {status.trim().toLowerCase() === 'approved' && (
          <div
            role="status"
            className="approved-banner"
            style={bannerStyle('green')}
          >
            <p>
              <strong>
                {`Payment Request Approved By: ${shown(decisionUser)} On: ${shown(formatEtDate(decisionAt))}`}
              </strong>
            </p>
          </div>
        )}
        {/* AB#ST-018, criterion 4 (BAN-06, BR-MPA-23): red banner once the request is Rejected, with the reason. */}
        {status.trim().toLowerCase() === 'rejected' && (
          <div
            role="status"
            className="rejected-banner"
            style={bannerStyle('red')}
          >
            <p>
              <strong>
                {`Payment Request Rejected By: ${shown(decisionUser)} On: ${shown(formatEtDate(decisionAt))}`}
              </strong>
            </p>
            <p>{`Reason for Rejection: ${shown(rejectionReason)}`}</p>
          </div>
        )}
        {/* AB#ST-019, criterion 3 (BAN-07, BR-MPA-23): blue banner once the request is Cancelled, with the reason. */}
        {status.trim().toLowerCase() === 'cancelled' && (
          <div
            role="status"
            className="cancelled-banner"
            style={bannerStyle('blue')}
          >
            <p>
              <strong>
                {`Payment Request Cancelled By: ${shown(decisionUser)} On: ${shown(formatEtDate(decisionAt))}`}
              </strong>
            </p>
            <p>{`Note: ${shown(cancellationReason)}`}</p>
          </div>
        )}
      </section>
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
      {/* AB#PAM-12, U-07 criterion 3: left column (Status Tracker, Request Summary, Original Email); Notes card on the right. */}
      <div className="pr-layout" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: '12px' }}>
      <div className="pr-main" style={{ flex: '1 1 360px', minWidth: 0 }}>
      <nav aria-label="Status Tracker" id="pr-tracker">
        <ol className="tracker">
          {trackerStates(currentIndex, cancelled).map((s) => (
            <li
              key={s.label}
              className={`tracker-step tracker-${s.state}`}
              aria-current={s.state === 'current' ? 'step' : undefined}
            >
              {s.label}
            </li>
          ))}
        </ol>
      </nav>

      {tab === 'info' && (
        <>
          <section aria-labelledby="pr-summary">
            <h2 id="pr-summary">Request Summary</h2>
            <dl>
              <dt>Status</dt>
              <dd>{shown(shownStatus)}</dd>
              <dt>Received Date</dt>
              <dd>{shown(formatEtDateTime(row.receivedDate))}</dd>
              <dt>Due Date</dt>
              <dd>{shown(formatEtDateTime(row.dueDate))}</dd>
              <dt>Request Reason</dt>
              <dd>{shown(requestReason)}</dd>
              <dt>Other Detail</dt>
              <dd>{shown(otherDetail)}</dd>
              <dt>Requested Amount</dt>
              <dd>{shown(formatAmountValue(requestedAmount))}</dd>
            </dl>
          </section>

          <section aria-labelledby="pr-owners">
            <h2 id="pr-owners">Owners</h2>
            {owners.length === 0 ? (
              <p>No owners assigned.</p>
            ) : (
              <ul>
                {owners.map((e) => (
                  <li key={e}><EmailLink address={e} /></li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="pr-grant">
            <h2 id="pr-grant">Grant Summary</h2>
            {/* AB#ST-004, criterion 2 (BR-ALR-03): the related grant's alerts as alert cards, in display order, with full names. */}
            {alerts.length > 0 && (
              <div id="pr-grant-alerts">
                <AlertCards alerts={alerts} />
              </div>
            )}
            <div className="table-scroll">
              <table aria-label="Grant Summary">
                <thead>
                  <tr>
                    <th scope="col">FAIN</th>
                    <th scope="col">Recipient</th>
                    <th scope="col">Grant Program</th>
                    <th scope="col">Document Number</th>
                  </tr>
                </thead>
                <tbody>
                  {grants.map((g) => (
                    <tr key={g.grantId}>
                      {/* AB#ST-003, criteria 1-2: FAIN opens Grant Detail, recipient opens Recipient Detail, Grant Program its page. */}
                      <td><ValueLink href={grantDetailHref(g.grantId)} value={g.fain} /></td>
                      <td><ValueLink href={recipientDetailHref(g.recipient)} value={g.recipient} /></td>
                      {/* AB#ST-003, criterion 2 (FR-GEN-09): the Grant Program opens the record of that value. */}
                      <td><ValueLink href={grantProgramHref(g.grantProgram)} value={g.grantProgram} /></td>
                      <td>{shown(g.documentNumber)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* ST-012 criterion 3 (FR-GDP-06): one line per linked grant. Blocked: the FR-GDP-06 column definitions and the
              financial data of each grant are not in the repository (AB#ST-012, criterion 3). Only the FAIN and the
              document number of each line are shown until they are supplied; no figures are invented here. */}
          <section aria-labelledby="pr-financial">
            <h2 id="pr-financial">Financial Summary</h2>
            <p>The FR-GDP-06 financial columns are not available yet.</p>
            <div className="table-scroll">
              <table aria-label="Financial Summary">
                <thead>
                  <tr>
                    <th scope="col">FAIN</th>
                    <th scope="col">Document Number</th>
                  </tr>
                </thead>
                <tbody>
                  {grants.length === 0 ? (
                    <tr><td colSpan={2}>{NOT_AVAILABLE}</td></tr>
                  ) : (
                    grants.map((g) => (
                      <tr key={g.grantId}>
                        <td><ValueLink href={grantDetailHref(g.grantId)} value={g.fain} /></td>
                        <td>{shown(g.documentNumber)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section aria-labelledby="pr-original">
            <h2 id="pr-original">Original Email Request</h2>
            {originalEmail ? (
              <>
                <dl>
                  <dt>From</dt>
                  <dd><FromLink e={originalEmail} /></dd>
                  {/* AB#PAM-12, U-07 criterion 4: the date of the original email is labelled Sent and shows the Eastern zone name. */}
                  <dt>Sent</dt>
                  <dd>{shown(formatSentDateTime(originalEmail.sentAt))}</dd>
                  <dt>To</dt>
                  <dd><EmailLinks value={originalEmail.toAddresses} fallback={NOT_AVAILABLE} /></dd>
                  <dt>Cc</dt>
                  <dd><EmailLinks value={originalEmail.ccAddresses} fallback={NOT_AVAILABLE} /></dd>
                  <dt>Subject</dt>
                  <dd>{shown(originalEmail.subject)}</dd>
                </dl>
                <div className="email-body" style={{ whiteSpace: 'pre-wrap' }}>{originalEmail.body}</div>
              </>
            ) : (
              <p>{NOT_AVAILABLE}</p>
            )}
          </section>

          {/* AB#PAM-10, criterion 4: attachments of the request. */}
          <section aria-labelledby="pr-attachments">
            <h2 id="pr-attachments">Attachments</h2>
            <PaymentRequestAttachmentList attachments={attachments} />
          </section>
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
          {/* AB#PAM-10, criterion 4: attachments of the request, also on the Emails tab. */}
          <h3 id="pr-emails-attachments">Attachments</h3>
          <PaymentRequestAttachmentList attachments={attachments} />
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
                      <td>{e.eventType}</td>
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
      {/* AB#PAM-12, U-07 criterion 3: Notes card on the right. No notes list is supplied to this page, so it shows the empty state. */}
      <aside aria-label="Notes" className="pr-side" style={{ flex: '0 0 26%', minWidth: '280px' }}>
        <section className="card" aria-labelledby="pr-notes">
          <h2 id="pr-notes">Notes</h2>
          <p>No notes to display</p>
        </section>
      </aside>
      </div>
    </main>
  );
}
