// AB#ST-009, FR-RPT-08: the Payment Request Alerts report (read-only). Rows, tabs, filters, tiles and breakdowns.
import type { PaymentQueueRow } from './contactStore';
import { displayRequestStatus, isDecidedRequest, paymentRequestAlertList, PMT_REQ_TAGS } from './paymentRequestAlerts';

// AB#ST-009, criterion 1: the two tabs. Active = undecided requests; All = every request (decided ones included).
export type PaymentRequestAlertsTab = 'active' | 'all';
export function parsePaymentRequestAlertsTab(raw: string | null | undefined): PaymentRequestAlertsTab {
  return raw === 'all' ? 'all' : 'active';
}

// AB#PAM-14, G-RPT-48 (AC6): the statuses counted in the Payment Requests Breakdown donut, in order.
export const PR_ALERT_STATUSES: readonly string[] = [
  'In Progress',
  'Needs Routing',
  'Overdue',
  'Due Soon',
  'Approved',
  'Rejected',
  'Cancelled',
];
// AB#PAM-14, G-RPT-48 (AC6): the breakdown labels of the three alert statuses (the PmtReq names); other statuses keep their name.
const PR_BREAKDOWN_LABELS: Record<string, string> = {
  'Needs Routing': PMT_REQ_TAGS.needsRouting,
  Overdue: PMT_REQ_TAGS.overdue,
  'Due Soon': PMT_REQ_TAGS.dueSoon,
};
// AB#PAM-14, G-RPT-46 (AC4): the ALERT box opens on these tags when the request has no Alert parameter.
export const PR_DEFAULT_ALERTS: readonly string[] = [
  PMT_REQ_TAGS.needsRouting,
  PMT_REQ_TAGS.overdue,
  PMT_REQ_TAGS.dueSoon,
  PMT_REQ_TAGS.pending,
];
// AB#ST-009, criterion 1 (Archived – Decision Breakdown): the decided statuses.
export const PR_ALERT_DECISIONS: readonly string[] = ['Approved', 'Rejected', 'Cancelled', 'Return of Funds'];

// AB#ST-009, criterion 3 (filters): values inside one filter combine with OR, different filters with AND. Decision, Decision By
// and Decision On apply to the All tab only. Decision On is an inclusive YYYY-MM-DD range ('' = no bound).
export interface PaymentRequestAlertFilters {
  portfolio: string[];
  region: string[];
  grantProgram: string[];
  programOffice: string[];
  // AB#PAM-14, G-RPT-45 (AC2): the RECIPIENT box (row 2).
  recipient: string[];
  gsModule: string[];
  status: string[];
  gms: string[];
  gmo: string[];
  alert: string[];
  decision: string[];
  decisionBy: string[];
  decisionOnFrom: string;
  decisionOnTo: string;
}

// One row of the grid, with the display values the report needs.
export interface PaymentRequestAlertRow {
  id: number;
  requestId: string;
  fains: string[];
  recipients: string[];
  alerts: string[];
  receivedDate: string;
  dueDate: string;
  owners: string;
  // The status shown (In Progress, Needs Routing, Overdue, Due Soon, or the stored decided status).
  status: string;
  decided: boolean;
  decision: string;
  decisionBy: string;
  decisionOn: string;
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  gsModule: string;
  gms: string[];
  gmo: string[];
  // The computed alert tags of the request (PmtReq ... names), used by the tiles.
  tags: string[];
}

const listOfPeople = (v: string): string[] =>
  String(v)
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');

// AB#ST-009, criterion 2: the FAIN and recipient values of a request (each value links on its own).
const valuesOf = (values: string[] | undefined, joined: string): string[] => {
  if (values !== undefined) return values.filter((v) => v.trim() !== '');
  return joined.trim() === '' ? [] : [joined.trim()];
};

// AB#ST-009, criteria 1-4: the report rows of the payment request queue rows. storedStatusOf gives the stored workflow status of a
// request (Open, Needs Routing, Approved, ...); the shown status and the decided state follow the shared payment request rules.
export function paymentRequestAlertRows(
  queueRows: readonly PaymentQueueRow[],
  storedStatusOf: (requestNumber: string) => string,
  nowMs: number
): PaymentRequestAlertRow[] {
  const now = new Date(nowMs);
  return queueRows.map((r) => {
    const stored = storedStatusOf(String(r.requestNumber)).trim();
    const decision = String(r.decision).trim();
    const dueDate = String(r.dueDate);
    return {
      id: Number(r.id),
      requestId: String(r.requestNumber),
      fains: valuesOf(r.fainValues, String(r.fain)),
      recipients: valuesOf(r.recipientValues, String(r.recipient)),
      alerts: paymentRequestAlertList({ alert: String(r.alert), alertTags: r.alertTags }),
      receivedDate: String(r.receivedDate),
      dueDate,
      owners: String(r.owners),
      status: displayRequestStatus({ status: stored, decision, dueAt: dueDate }, now),
      decided: isDecidedRequest({ status: stored, decision }),
      decision,
      decisionBy: String(r.decisionBy).trim(),
      decisionOn: String(r.decisionOn),
      portfolio: String(r.portfolio),
      region: String(r.region),
      grantProgram: String(r.grantProgram),
      programOffice: String(r.programOffice),
      gsModule: String(r.gsModule),
      gms: listOfPeople(String(r.gms)),
      gmo: listOfPeople(String(r.gmo)),
      tags: [...(r.alertTags ?? [])],
    };
  });
}

// AB#ST-009, criterion 1 / 3: the rows of a tab before the grid filters. Active = undecided requests.
export function paymentRequestAlertTabRows(rows: readonly PaymentRequestAlertRow[], tab: PaymentRequestAlertsTab): PaymentRequestAlertRow[] {
  return tab === 'all' ? [...rows] : rows.filter((r) => !r.decided);
}

// The calendar day (Eastern, as the grid shows dates) of a stored value, as YYYY-MM-DD; '' when the value cannot be read.
const ET_DAY_FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
export function decisionDayOf(value: string): string {
  const v = value.trim();
  if (v === '') return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const t = Date.parse(v);
  if (Number.isNaN(t)) return '';
  const parts: Record<string, string> = {};
  for (const p of ET_DAY_FORMAT.formatToParts(new Date(t))) parts[p.type] = p.value;
  return `${parts.year}-${parts.month}-${parts.day}`;
}

// AB#ST-009, criterion 3 (Decision On range): a date filter value is kept only when it is a YYYY-MM-DD date; anything else is no bound.
export function dateFilterValue(raw: string | null | undefined): string {
  const v = (raw ?? '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : '';
}

// AB#ST-009, criteria 2-3: the rows of the tab that match the grid filters. The filters do not change the tiles and charts.
export function filterPaymentRequestAlertRows(
  rows: readonly PaymentRequestAlertRow[],
  tab: PaymentRequestAlertsTab,
  f: PaymentRequestAlertFilters
): PaymentRequestAlertRow[] {
  const pick = (values: string[]) => values.filter((v) => v.trim() !== '');
  const anyOf = (wanted: string[], have: string[]) => wanted.length === 0 || wanted.some((w) => have.includes(w));
  const portfolio = pick(f.portfolio);
  const region = pick(f.region);
  const grantProgram = pick(f.grantProgram);
  const programOffice = pick(f.programOffice);
  const recipient = pick(f.recipient ?? []);
  const gsModule = pick(f.gsModule);
  const status = pick(f.status);
  const gms = pick(f.gms);
  const gmo = pick(f.gmo);
  const alert = pick(f.alert);
  const decision = tab === 'all' ? pick(f.decision) : [];
  const decisionBy = tab === 'all' ? pick(f.decisionBy) : [];
  const onFrom = tab === 'all' ? f.decisionOnFrom : '';
  const onTo = tab === 'all' ? f.decisionOnTo : '';
  const inDecisionRange = (r: PaymentRequestAlertRow): boolean => {
    if (onFrom === '' && onTo === '') return true;
    const day = decisionDayOf(r.decisionOn);
    if (day === '') return false;
    return (onFrom === '' || day >= onFrom) && (onTo === '' || day <= onTo);
  };
  return paymentRequestAlertTabRows(rows, tab).filter(
    (r) =>
      anyOf(portfolio, [r.portfolio]) &&
      anyOf(region, [r.region]) &&
      anyOf(grantProgram, [r.grantProgram]) &&
      anyOf(programOffice, [r.programOffice]) &&
      anyOf(recipient, r.recipients) &&
      anyOf(gsModule, [r.gsModule]) &&
      anyOf(status, [r.status]) &&
      anyOf(gms, r.gms) &&
      anyOf(gmo, r.gmo) &&
      anyOf(alert, r.alerts) &&
      anyOf(decision, [r.decision]) &&
      anyOf(decisionBy, [r.decisionBy]) &&
      inDecisionRange(r)
  );
}

export interface PaymentRequestAlertTile {
  label: string;
  count: number;
}

// AB#PAM-14, G-RPT-47 (AC5): tiles 2x2: Total Active Payment Requests, Needs Routing, Overdue and Due Soon, over the undecided requests.
export function paymentRequestAlertTiles(rows: readonly PaymentRequestAlertRow[]): PaymentRequestAlertTile[] {
  const active = rows.filter((r) => !r.decided);
  const count = (tag: string) => active.filter((r) => r.tags.includes(tag)).length;
  return [
    { label: 'Total Active Payment Requests', count: active.length },
    { label: 'Payment Requests Needs Routing', count: count(PMT_REQ_TAGS.needsRouting) },
    { label: 'Payment Requests Overdue', count: count(PMT_REQ_TAGS.overdue) },
    { label: 'Payment Requests Due Soon', count: count(PMT_REQ_TAGS.dueSoon) },
  ];
}

// AB#PAM-14, G-RPT-48 (AC6): the breakdown counts by status. label is the chart label; status is the status the row carries.
export function paymentRequestStatusBreakdown(rows: readonly PaymentRequestAlertRow[]): { label: string; value: number; status: string }[] {
  return PR_ALERT_STATUSES.map((status) => ({
    label: PR_BREAKDOWN_LABELS[status] ?? status,
    status,
    value: rows.filter((r) => r.status === status).length,
  }));
}

// AB#ST-009, criterion 1 (Archived – Decision Breakdown): the decided requests counted under each decided status.
export function paymentRequestDecisionBreakdown(rows: readonly PaymentRequestAlertRow[]): { label: string; value: number }[] {
  return PR_ALERT_DECISIONS.map((label) => ({ label, value: rows.filter((r) => r.decided && r.status === label).length }));
}
