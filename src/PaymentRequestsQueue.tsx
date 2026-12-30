import type { CSSProperties } from 'react';
import type { PaymentQueueRow } from './contactStore';
import type * as PagerModule from './Pager';
import type * as GridControlsModule from './gridControls';
import type * as LinkedFiltersModule from './linkedFilters';

// AB#ST-013, FR-GRID-03 and AB#ST-009 (MSG-07): the paging helpers, the Pager and the empty-grid message. They are loaded
// when the queue is rendered, not when this module loads, because a plain test harness loads this module without
// resolving .tsx imports (the queue's pure helpers are tested that way).
function pagerModule(): typeof PagerModule {
  return require('./Pager');
}

// AB#ST-026, criterion 1: the shared filter select (gridControls.tsx), loaded the same way as the Pager.
function gridControlsModule(): typeof GridControlsModule {
  return require('./gridControls');
}

// ST-010 (FR-MPA-03): Payment Requests Queue at Home -> Payment Requests.

// AB#ST-025 tags, mirrored from PMT_REQ_TAGS in paymentRequestAlerts.ts. They are kept here so this module does not
// require a .ts file at run time (the queue module is also loaded by a plain CommonJS test harness).
const PMT_REQ_TAGS = {
  needsRouting: 'PmtReq Needs Routing',
  overdue: 'PmtReq Overdue',
  dueSoon: 'PmtReq Due Soon',
} as const;

// Same rule as paymentRequestAlertList in paymentRequestAlerts.ts: the stored alert first, then the computed tags.
function paymentRequestAlertList(r: { alert: string; alertTags?: string[] }): string[] {
  return [...(r.alert.trim() !== '' ? [r.alert] : []), ...(r.alertTags ?? [])];
}

// AB#ST-004, BR-ALR-01 (PAM_RULE_sortAlerts): the display order of alerts when a record has several.
export const ALERT_DISPLAY_ORDER: readonly string[] = [
  'New Recipient',
  'UEI Expired',
  'UEI Exp 30 Days',
  'UEI Exp 60 Days',
  'UEI Exp 120 Days',
  'UEI Registration Missing',
  'PmtReq Needs Routing',
  'PmtReq Overdue',
  'PmtReq Due Soon',
  'PmtReq Pending',
  'SF-425 Review 14+ Days',
  'SF-425 Review',
  'SF-425 Delinquent 14+ Days',
  'SF-425 Delinquent',
  'NCC Open',
  'NCC Past End Date',
  'NCC 30 Days Until Close',
  'NCC 90 Days Until Close',
  'PAA Open',
  'PAA Past End Date',
  'PAA Active 1+ Year',
  'PAA Active 45+ Days',
  'Carryover Available',
  'Closeout Past Due',
  'Closeout Ready',
  'Closeout Period',
  'Full Drawdown 120 Days',
  'No Drawdown 180+ Days',
  'No Drawdown 120 Days',
  'No Drawdown 90 Days',
  'No GMS',
  'No GMO',
  'No PO',
  'No PAO',
];
const ALERT_RANK: ReadonlyMap<string, number> = new Map(ALERT_DISPLAY_ORDER.map((name, i): [string, number] => [name, i]));

// AB#R-27, criterion 4 (BR-ALR-00): names stored as alerts that are not in the alert list. They are not shown as tags.
export const NOT_AN_ALERT: readonly string[] = ['Closed Grant'];

// AB#R-27, criterion 4 (BR-ALR-00): the alerts a request shows in its grid, filters, search and export (NOT_AN_ALERT left out).
function shownAlertList(r: { alert: string; alertTags?: string[] }): string[] {
  return paymentRequestAlertList(r).filter((a) => !NOT_AN_ALERT.includes(a));
}

// AB#ST-004, criterion 3 (BR-ALR-01): alerts in display order. Names not in the list go last, in their own order.
export function sortAlertsByDisplayOrder(alerts: readonly string[]): string[] {
  const last = ALERT_DISPLAY_ORDER.length;
  return [...alerts].sort((a, b) => (ALERT_RANK.get(a) ?? last) - (ALERT_RANK.get(b) ?? last));
}

// AB#ST-004, criterion 1 (BR-ALR-02, grid tags): background and text colour of each grid tag.
const GRID_TAG_COLORS = {
  red: { background: '#F4E3DB', color: '#B50909' },
  blue: { background: '#E7F6F8', color: '#2E6276' },
  yellow: { background: '#FAF3D1', color: '#7A591A' },
  grey: { background: '#E9E9E9', color: '#434343' },
  green: { background: '#ECF3EC', color: '#005C0F' },
} as const;
type GridTagTone = keyof typeof GRID_TAG_COLORS;
const GRID_TAG_TONE_BY_ALERT: ReadonlyMap<string, GridTagTone> = new Map<string, GridTagTone>([
  ...['SF-425 Review 14+ Days', 'SF-425 Delinquent 14+ Days', 'Closeout Past Due', 'UEI Expired', 'PmtReq Overdue'].map((n): [string, GridTagTone] => [n, 'red']),
  // The catalogue names (alertCatalogue.ts) are listed beside the BR-ALR-02 names, so each alert gets its tone whichever name it carries.
  // AB#PAM-12, U-06 criterion 2: the "PmtReq Needs Routing" badge is blue.
  ...['UEI Exp 120 Days', 'Full Drawdown 120 Days', 'Full Draw 120 Days', 'Carryover Available', 'No GMS', 'No GMO', 'No PO', 'No PAO', 'UEI Exp 60 Days', 'PAA Active 1+ Year', 'NCC 90 Days Until Close', 'New Recipient', 'PmtReq Needs Routing'].map((n): [string, GridTagTone] => [n, 'blue']),
  ...['SF-425 Review', 'SF-425 Delinquent', 'No Drawdown 180+ Days', 'No Draw 180+ Days', 'NCC 30 Days Until Close', 'PAA Active 45+ Days', 'UEI Exp 30 Days', 'PmtReq Pending', 'PmtReq Due Soon'].map((n): [string, GridTagTone] => [n, 'yellow']),
  ...['No Drawdown 90 Days', 'No Draw 90 Days', 'Closeout Period', 'NCC Past End Date', 'PAA Past End Date'].map((n): [string, GridTagTone] => [n, 'grey']),
  ['Closeout Ready', 'green'],
]);

// AB#ST-004, criterion 1 (BR-ALR-02): the style of a grid tag; alerts not listed in BR-ALR-02 use the blue default.
export function gridAlertStyle(alert: string): { background: string; color: string } {
  return GRID_TAG_COLORS[GRID_TAG_TONE_BY_ALERT.get(alert) ?? 'blue'];
}

// AB#ST-007, AC1 (00-shared.md, Grid): an empty value shows a dash (FR-GEN-08, the same dash as emptyValue.ts). Kept here, not
// imported, because this module is loaded by a plain test harness that cannot resolve .ts imports.
export const GRID_EMPTY_DASH = '–';
function dashIfEmpty(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  return s.trim() === '' ? GRID_EMPTY_DASH : s;
}

// AB#PAM-12, U-03b criterion 1 (AC1): a grid cell shows at most this many alert badges, then "+N more".
export const GRID_BADGE_LIMIT = 2;

// AB#ST-004, criterion 1 (BR-ALR-02, FR-GEN-04): one alert badge per alert, in display order, with its colours.
// AB#ST-007, AC3 (00-shared.md, Alert badges): 9px semibold tags, one per line, an empty list shows the dash.
// AB#PAM-12, U-03b criterion 1 (AC1): at most two badges, then "+N more" for the rest.
// AB#PAM-14, G-RPT-04 (AC6, AC7): the report grids pass all=true, so every alert of the row gets its own tag (no "+N more").
export function AlertBadges({ alerts: rawAlerts, all = false }: { alerts: readonly string[]; all?: boolean }) {
  // AB#R-27, criterion 4 (BR-ALR-00): "Closed Grant" is not an alert, so it is never shown as a tag. The stored row keeps it.
  const alerts = rawAlerts.filter((a) => !NOT_AN_ALERT.includes(a));
  if (alerts.length === 0) return <>{GRID_EMPTY_DASH}</>;
  const sorted = sortAlertsByDisplayOrder(alerts);
  // AB#PAM-12, U-06 criterion 2: the PmtReq Needs Routing and PmtReq Overdue badges are always shown; other alerts fill the rest
  // of the limit, so a request with many alerts cannot hide either of them.
  const isPmtReqBadge = (a: string) => a === PMT_REQ_TAGS.needsRouting || a === PMT_REQ_TAGS.overdue;
  const pmtReq = sorted.filter(isPmtReqBadge);
  const others = sorted.filter((a) => !isPmtReqBadge(a));
  const limit = all ? sorted.length : Math.max(GRID_BADGE_LIMIT, pmtReq.length);
  const shown = sortAlertsByDisplayOrder([...pmtReq, ...others.slice(0, Math.max(0, limit - pmtReq.length))]);
  const hidden = sorted.length - shown.length;
  // One flat list of badges (each on its own line), so the rendered children are the badges themselves.
  const badges = shown.map((a, i) => (
    <span
      key={`${i}-${a}`}
      className="badge"
      style={{ ...gridAlertStyle(a), display: 'table', padding: '2px 4px', marginBottom: '2px', fontSize: '9px', fontWeight: 600, borderRadius: '2px' }}
    >
      {a}
    </span>
  ));
  if (hidden > 0) {
    badges.push(
      <span key="more" className="badge-more" style={{ display: 'table', padding: '2px 4px', marginBottom: '2px', fontSize: '9px', fontWeight: 600, color: '#434343' }}>
        {`+${hidden} more`}
      </span>,
    );
  }
  return <>{badges}</>;
}

// AB#R-66: the Return of Funds tab reads two more values of each row, filled by the store: the PMS status (Status column)
// and the Return of Funds tracking status (Decision column of that tab). A row with a tracking status is a reopen request.
export type QueueRow = PaymentQueueRow & { pmsStatus?: string; returnOfFundsStatus?: string };

export type QueueTab = 'active' | 'needsRouting' | 'overdue' | 'dueSoon' | 'returnOfFunds' | 'archive';

// AB#ST-015, criterion 1 (FR-UI-05): the queue tabs in Appian order, each with its live count.
// AB#PAM-14, U-07 G-PRQ-02 (AC3, AC4): the tabs in Appian order, ACTIVE, NEEDS ROUTING, OVERDUE, DUE SOON, ARCHIVE. The DUE SOON
// tab is listed only when at least one request is due soon (see the render below).
export const QUEUE_TABS: { key: QueueTab; label: string }[] = [
  { key: 'active', label: 'Active' },
  { key: 'needsRouting', label: 'Needs Routing' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'dueSoon', label: 'Due Soon' },
  // AB#R-66, criterion 1 (AC1): RETURN OF FUNDS sits between OVERDUE/DUE SOON and ARCHIVE.
  { key: 'returnOfFunds', label: 'Return of Funds' },
  { key: 'archive', label: 'Archive' },
];

// AB#ST-015, criterion 1: the card title shown for each tab.
// AB#PAM-14, U-07 G-PRQ-03: the Due Soon card title follows its tab.
export const QUEUE_CARD_TITLES: Record<QueueTab, string> = {
  active: 'Active Payment Requests',
  needsRouting: 'Needs Routing Payment Requests',
  overdue: 'Overdue Payment Requests',
  dueSoon: 'Due Soon Payment Requests',
  // AB#R-66, criterion 2 (AC2): the card title of the Return of Funds tab.
  returnOfFunds: 'Return of Funds Payment Requests',
  archive: 'Archive Payment Requests',
};

// AB#ST-012, FR-GRID-02: each filter is a multi-select; its selected values are a list (empty = not filtered).
export interface QueueFilters {
  portfolio: string[];
  region: string[];
  grantProgram: string[];
  programOffice: string[];
  recipient: string[];
  gsModule: string[];
  gms: string[];
  gmo: string[];
  alert: string[];
  // Archive only (ST-010 AC4).
  decision: string[];
  decisionBy: string[];
  // AB#PAM-14, U-07 G-PRQ-27 (AC9): DECISION ON is a date range, inclusive, in ET calendar days (YYYY-MM-DD); blank = open end.
  decisionOnFrom: string[];
  decisionOnTo: string[];
  // AB#ST-006, criterion 1: the SEARCH box text (one value; blank means no keyword search).
  keyword?: string[];
  // AB#R-66, criterion 2 (AC2): Return of Funds tab only. STATUS is the PMS status; RETURN OF FUNDS STATUS is the tracking status.
  status?: string[];
  returnOfFundsStatus?: string[];
}

// AB#R-66, criterion 2 (AC2): the filters that belong to the Return of Funds tab only.
const RETURN_OF_FUNDS_FILTER_KEYS: (keyof QueueFilters)[] = ['status', 'returnOfFundsStatus'];

// AB#R-66, criterion 2 (AC2): the STATUS values picked when the tab opens (Open, Pending and Re-opened, as in Appian).
export const RETURN_OF_FUNDS_DEFAULT_STATUS: string[] = ['Open', 'Pending', 'Re-opened'];

// AB#R-66, criterion 2 (AC2): the RETURN OF FUNDS STATUS choices (the tracking statuses of returnOfFundsTracking.ts).
export const RETURN_OF_FUNDS_STATUS_CHOICES: string[] = [
  'Return Of Funds Requested', 'Return Of Funds Re-Opened', 'Return Of Funds Verified', 'Return Of Funds Closed',
];

// AB#ST-012, AC4: the page defaults. This page has no pre-selected filters, so Clear Filters resets to none selected.
export const QUEUE_DEFAULT_FILTERS: QueueFilters = {
  portfolio: [], region: [], grantProgram: [], programOffice: [], recipient: [], gsModule: [], gms: [], gmo: [], alert: [],
  decision: [], decisionBy: [], decisionOnFrom: [], decisionOnTo: [], keyword: [],
};

const ARCHIVE_FILTER_KEYS: (keyof QueueFilters)[] = ['decision', 'decisionBy', 'decisionOnFrom', 'decisionOnTo'];

// AB#PAM-14, U-07 G-PRQ-28 (AC10): the DECISION values, always listed (lov/payment-request-decisions.csv).
export const QUEUE_DECISION_CHOICES: string[] = ['Approved', 'Rejected', 'Return of Funds', 'Cancelled'];

// AB#PAM-14, U-07 G-PRQ-27 (AC9): the ET calendar day (YYYY-MM-DD) of a date-time value; '' when it cannot be read.
function etDayOf(value: string): string {
  const v = value.trim();
  if (v === '') return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const t = Date.parse(v);
  if (Number.isNaN(t)) return '';
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(t));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

// AB#PAM-11, criteria 2-4 (N-02): the choices of the filters that come from the reference lists (queueFilterOptions in
// routes/grantHelpers.ts). A filter without its list here draws its choices from the rows on screen.
export interface QueueFilterChoices {
  portfolio: string[];
  region: string[];
  grantProgram: string[];
  programOffice: string[];
  gsModule: string[];
  alert: string[];
  // AB#PAM-11, criterion 6 (AC6): the grantor staff choices of GMS and GMO (names), with their "Name (email)" labels by filter.
  gms?: string[];
  gmo?: string[];
  peopleLabels?: Record<string, Record<string, string>>;
}

// AB#PAM-11, criterion 6 (AC6): the name of a people filter value ("Name (email)" or a plain name). Kept in step with
// peopleFilterName in stores/grantModel.ts (this module cannot import a .ts file when it is loaded by the test harness).
export function personFilterName(value: string): string {
  const v = value.trim();
  const m = /^(.*\S)\s+\([^()\s]+@[^()\s]+\)$/.exec(v);
  return m ? m[1] : v;
}

// AB#ST-012: the selected values of one filter, without blank entries. A single string is read as one value.
function selectedValues(v: string[] | string | undefined): string[] {
  const list = Array.isArray(v) ? v : v === undefined ? [] : [v];
  return list.filter((x) => x.trim() !== '');
}

// AB#ST-012, criteria 1-2: values inside one filter combine with OR (the row matches any of them); an empty filter matches all rows.
function anyMatch(wanted: string[], have: string[]): boolean {
  return wanted.length === 0 || wanted.some((w) => have.includes(w));
}

// AB#PAM-14, U-07 G-PRQ-27 (AC9, FR-RPT-08): an ET calendar day within the inclusive range; a blank end is open. A row
// with no readable date only matches when no range is set.
function inDateRange(value: string, from: string, to: string): boolean {
  if (from === '' && to === '') return true;
  const day = etDayOf(value);
  if (day === '') return false;
  return (from === '' || day >= from) && (to === '' || day <= to);
}

// ST-010 AC3/AC6, AB#PAM-12, criterion 3 and U-06 AC4: "M/D/YYYY h:mm AM/PM" (US Eastern time, no zone text; AB#PAM-14 U-04
// G-PRQ-18). A date-only value has no time of day, so it is the start of that day (12:00 AM), as the spec's date-time form requires.
export function formatEtDateTime(value: string): string {
  const v = value.trim();
  if (v === '') return '';
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  // AB#PAM-14, U-04 G-PRQ-18, G-PRD-15 (AC7, AC8): date-only values show 12:00 AM with no zone text.
  if (dateOnly) return `${Number(dateOnly[2])}/${Number(dateOnly[3])}/${dateOnly[1]} 12:00 AM`;
  const t = Date.parse(v);
  if (Number.isNaN(t)) return '';
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(new Date(t));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  // AB#PAM-14, U-04 G-PRQ-18, G-PRD-15 (AC7, AC8): "M/D/YYYY h:mm AM/PM" with no zone text.
  return `${part('month')}/${part('day')}/${part('year')} ${part('hour')}:${part('minute')} ${part('dayPeriod').toUpperCase()}`;
}

// ST-010 AC1 / BR-MPA-40: tab membership. The approved queue-status rules were not supplied with the story, so these
// are the plainest rules the stored data gives (AB#ST-010 criterion 1; assumption, to be confirmed by the BA):
// - Archive: a decision is recorded (Decision columns are filled).
// - Active: undecided (no decision recorded).
// - Needs Routing, Overdue, Due in 1 Day: undecided and carrying the matching BR-MPA-70 tag (AB#ST-025 criteria 1-3).
export function inQueueTab(tab: QueueTab, r: QueueRow, nowMs: number): boolean {
  void nowMs;
  const decided = r.decision.trim() !== '';
  const tags = r.alertTags ?? [];
  // AB#R-66, criteria 1 and 3 (AC1, AC3): a reopen request (tracking status set) is in the Return of Funds tab and not in Archive.
  const reopen = (r.returnOfFundsStatus ?? '').trim() !== '';
  switch (tab) {
    case 'archive':
      return decided && !reopen;
    case 'returnOfFunds':
      return reopen;
    case 'active':
      return !decided;
    case 'needsRouting':
      return !decided && tags.includes(PMT_REQ_TAGS.needsRouting);
    case 'overdue':
      return !decided && tags.includes(PMT_REQ_TAGS.overdue);
    case 'dueSoon':
      return !decided && tags.includes(PMT_REQ_TAGS.dueSoon);
    default:
      return false;
  }
}

// ST-010 AC4: filters. The Archive-only decision filters apply to the Archive tab only.
// AB#ST-012, criteria 1-2: different filters combine with AND, values inside one filter with OR.
export function applyQueueFilters(rows: QueueRow[], tab: QueueTab, f: QueueFilters): QueueRow[] {
  const want = (k: keyof QueueFilters) => selectedValues(f[k]);
  const portfolio = want('portfolio');
  const region = want('region');
  const grantProgram = want('grantProgram');
  const programOffice = want('programOffice');
  const recipient = want('recipient');
  const gsModule = want('gsModule');
  // AB#PAM-11, criterion 6 (AC6): a "Name (email)" value matches the grantor by name (see peopleFilterName in stores/grantModel.ts).
  const gms = want('gms').map(personFilterName);
  const gmo = want('gmo').map(personFilterName);
  const alert = want('alert');
  const decision = want('decision');
  const decisionBy = want('decisionBy');
  const decisionOnFrom = want('decisionOnFrom')[0] ?? '';
  const decisionOnTo = want('decisionOnTo')[0] ?? '';
  // AB#R-66, criterion 2 (AC2): STATUS (PMS status) and RETURN OF FUNDS STATUS (tracking status), Return of Funds tab only.
  const status = want('status');
  const returnOfFundsStatus = want('returnOfFundsStatus');
  // AB#ST-006, criterion 1: the SEARCH text matches any of the request's shown values (case-insensitive).
  // AB#PAM-14, U-07 G-PRQ-08 (AC8): the grid values are searched too: grant fields, the decision fields and the dates as shown.
  const keyword = (want('keyword')[0] ?? '').trim().toLowerCase();
  const keywordMatch = (r: QueueRow) => keyword === '' || [
    String(r.requestNumber),
    shownAlertList(r).join(' '),
    listOf(r.fainValues, r.fain).join(' '),
    listOf(r.recipientValues, r.recipient).join(' '),
    String(r.owners),
    r.portfolio,
    r.region,
    r.grantProgram,
    r.programOffice,
    r.gsModule,
    r.gms,
    r.gmo,
    r.decision,
    r.decisionBy,
    r.pmsStatus ?? '',
    r.returnOfFundsStatus ?? '',
    formatEtDateTime(r.receivedDate),
    formatEtDateTime(r.dueDate),
    formatEtDateTime(r.decisionOn),
  ].some((v) => String(v ?? '').toLowerCase().includes(keyword));
  return rows.filter((r) =>
    keywordMatch(r) &&
    anyMatch(portfolio, [r.portfolio]) &&
    anyMatch(region, [r.region]) &&
    anyMatch(grantProgram, [r.grantProgram]) &&
    anyMatch(programOffice, [r.programOffice]) &&
    anyMatch(recipient, [r.recipient]) &&
    anyMatch(gsModule, [r.gsModule]) &&
    anyMatch(gms, r.gms.split(', ')) &&
    anyMatch(gmo, r.gmo.split(', ')) &&
    // AB#R-27, criterion 4: the ALERT filter matches only the alerts that are shown (Closed Grant is not one).
    anyMatch(alert, shownAlertList(r)) &&
    (tab !== 'archive' ||
      (anyMatch(decision, [r.decision]) && anyMatch(decisionBy, [r.decisionBy]) && inDateRange(r.decisionOn, decisionOnFrom, decisionOnTo))) &&
    (tab !== 'returnOfFunds' ||
      (anyMatch(status, [r.pmsStatus ?? '']) && anyMatch(returnOfFundsStatus, [r.returnOfFundsStatus ?? '']))));
}

// Rows of one tab after the filters; a tab's count is the length of this list (BR-MPA-40).
export function queueRowsFor(rows: QueueRow[], tab: QueueTab, f: QueueFilters, nowMs: number): QueueRow[] {
  return applyQueueFilters(rows.filter((r) => inQueueTab(tab, r, nowMs)), tab, f);
}

export function parseQueueTab(value: string | null): QueueTab | undefined {
  return QUEUE_TABS.find((t) => t.key === value)?.key;
}

// The first tab with items; Active when none has items.
export function defaultQueueTab(rows: QueueRow[], f: QueueFilters, nowMs: number): QueueTab {
  return QUEUE_TABS.find((t) => queueRowsFor(rows, t.key, f, nowMs).length > 0)?.key ?? 'active';
}

// AB#ST-014, FR-GRID-04: the columns a header can sort by.
export const QUEUE_SORT_KEYS = [
  'requestNumber', 'alert', 'fain', 'recipient', 'receivedDate', 'dueDate', 'owners', 'decision', 'decisionBy', 'decisionOn',
  // AB#R-66, criterion 2 (AC2): the Return of Funds columns Status (PMS status) and Decision (tracking status).
  'pmsStatus', 'returnOfFundsStatus',
] as const;
export type QueueSortKey = (typeof QUEUE_SORT_KEYS)[number];

interface QueueColumn {
  label: string;
  sort: QueueSortKey;
  // AB#PAM-12, U-06 criterion 3: the column's text alignment (Owner(s) is right-aligned).
  align?: 'right';
}

// AB#PAM-12, U-06 criterion 1: the columns in the order Request ID, Alerts, FAIN, Recipient, Received, Due Date, Owner(s).
const BASE_COLUMNS: QueueColumn[] = [
  { label: 'Request ID', sort: 'requestNumber' },
  { label: 'Alerts', sort: 'alert' },
  { label: 'FAIN', sort: 'fain' },
  { label: 'Recipient', sort: 'recipient' },
  // AB#PAM-14, U-07 G-PRQ-16 (AC11): the header reads "Received Date" on screen and in the export.
  { label: 'Received Date', sort: 'receivedDate' },
  { label: 'Due Date', sort: 'dueDate' },
  { label: 'Owner(s)', sort: 'owners', align: 'right' },
];
// ST-010 AC3: Archive adds the decision columns.
const ARCHIVE_COLUMNS: QueueColumn[] = [
  ...BASE_COLUMNS,
  { label: 'Decision', sort: 'decision' },
  { label: 'Decision By', sort: 'decisionBy' },
  { label: 'Decision On', sort: 'decisionOn' },
];
// AB#R-66, criterion 2 (AC2): the Return of Funds columns, in the order of the story. No Alerts column.
const RETURN_OF_FUNDS_COLUMNS: QueueColumn[] = [
  { label: 'Request ID', sort: 'requestNumber' },
  { label: 'FAIN', sort: 'fain' },
  { label: 'Status', sort: 'pmsStatus' },
  { label: 'Recipient', sort: 'recipient' },
  { label: 'Received Date', sort: 'receivedDate' },
  { label: 'Due Date', sort: 'dueDate' },
  { label: 'Owner(s)', sort: 'owners', align: 'right' },
  { label: 'Decision', sort: 'returnOfFundsStatus' },
  { label: 'Decision By', sort: 'decisionBy' },
  { label: 'Decision On', sort: 'decisionOn' },
];

// AB#ST-014, FR-GRID-04: the value a row sorts by. Blank values (and dates that cannot be read) give undefined, which sorts last.
function sortValueOf(r: QueueRow, key: QueueSortKey): string | number | undefined {
  const text = (v: string | undefined) => (v === undefined || v.trim() === '' ? undefined : v.trim());
  const time = (v: string | undefined) => {
    const t = v === undefined || v.trim() === '' ? NaN : Date.parse(v.trim());
    return Number.isNaN(t) ? undefined : t;
  };
  switch (key) {
    case 'requestNumber': return text(String(r.requestNumber));
    case 'alert': return text(shownAlertList(r).join(', '));
    case 'fain': return text(listOf(r.fainValues, r.fain).join(', '));
    case 'recipient': return text(listOf(r.recipientValues, r.recipient).join(', '));
    case 'receivedDate': return time(String(r.receivedDate));
    case 'dueDate': return time(String(r.dueDate));
    case 'owners': return text(String(r.owners));
    case 'decision': return text(String(r.decision));
    case 'decisionBy': return text(String(r.decisionBy));
    case 'decisionOn': return time(String(r.decisionOn));
    case 'pmsStatus': return text(r.pmsStatus);
    case 'returnOfFundsStatus': return text(r.returnOfFundsStatus);
    default: return undefined;
  }
}

// AB#ST-014, criteria 1-2: rows sorted by one column, ascending or descending. Blank values stay last in both directions.
// With no column (the page default) the rows keep the queue order.
export function sortQueueRows(rows: QueueRow[], sort: QueueSortKey | undefined, dir: 'asc' | 'desc'): QueueRow[] {
  if (sort === undefined) return rows;
  const d = dir === 'desc' ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = sortValueOf(a, sort);
    const y = sortValueOf(b, sort);
    if (x === undefined || y === undefined) return x === y ? 0 : x === undefined ? 1 : -1;
    if (typeof x === 'number' && typeof y === 'number') return (x - y) * d;
    return String(x).localeCompare(String(y), 'en', { sensitivity: 'base' }) * d;
  });
}

function queueParams(tab: QueueTab, f: QueueFilters): URLSearchParams {
  const p = new URLSearchParams();
  for (const k of Object.keys(f) as (keyof QueueFilters)[]) {
    // AB#R-66, criterion 2 (AC2): the Return of Funds filters belong to their own tab only.
    const onThisTab = ARCHIVE_FILTER_KEYS.includes(k)
      ? tab === 'archive'
      : RETURN_OF_FUNDS_FILTER_KEYS.includes(k) ? tab === 'returnOfFunds' : true;
    if (onThisTab) {
      // AB#ST-012: one query parameter per selected value.
      for (const v of selectedValues(f[k])) p.append(k, v);
    }
  }
  p.set('tab', tab);
  return p;
}

// AB#ST-013, FR-GRID-03: page and size are added only by the pager; tab and filter links start on page 1.
// AB#ST-014, criteria 1-2: a header link (order given) starts on page 1 of the sorted list; tab links carry no order (the default).
// AB#ST-010 / AB#ST-014: a header link keeps the single-request filter (?id=) of the queue it was opened with.
function queueHref(tab: QueueTab, f: QueueFilters, page?: number, size?: number, order?: string, requestId?: string): string {
  const p = queueParams(tab, f);
  if (page !== undefined) p.set('page', String(page));
  if (size !== undefined) p.set('size', String(size));
  if (order !== undefined) p.set('order', order);
  if (requestId !== undefined) p.set('id', requestId);
  return `/payment-requests?${p.toString()}`;
}

function options(values: string[], label: (v: string) => string = (v) => v): { value: string; label: string }[] {
  return [...new Set(values.filter((v) => v.trim() !== ''))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((v) => ({ value: v, label: label(v) }));
}

// AB#ST-003, criterion 1: each value of a Request ID opens its own record (a joined value matches no single record).
// Rows without the per-value lists (older data) fall back to the single value.
// AB#PAM-12, U-06 criterion 3: several values show one per line (each value is a block).
const LINE_STYLE: CSSProperties = { display: 'block' };
function ValueList({ values, hrefFor, emptyText = GRID_EMPTY_DASH }: { values: string[]; hrefFor: (v: string) => string; emptyText?: string }) {
  // AB#ST-007, AC1: an empty value shows a dash. AB#PAM-14, U-07 G-PRQ-19 (AC13): a FAIN with no grant shows an empty cell.
  if (values.length === 0) return <>{emptyText}</>;
  return (
    <>
      {values.map((v, i) => (
        <span key={`${i}-${v}`} style={LINE_STYLE}>
          <a href={hrefFor(v)}>{v}</a>
        </span>
      ))}
    </>
  );
}

// AB#PAM-12, U-06 criterion 3 (AC3): Owner(s) shows one email per line; the list is comma-joined in the row data.
// AB#PAM-14, U-07 G-PRQ-20 (AC14): Owner(s) shows a plain hyphen when there are no owners (Recipient keeps the en dash).
const OWNER_EMPTY_TEXT = '-';
function OwnerLines({ owners }: { owners: string }) {
  const list = owners.split(',').map((o) => o.trim()).filter((o) => o !== '');
  if (list.length === 0) return <>{OWNER_EMPTY_TEXT}</>;
  return (
    <>
      {list.map((o, i) => (
        <span key={`${i}-${o}`} style={LINE_STYLE}>{o}</span>
      ))}
    </>
  );
}

function listOf(values: string[] | undefined, joined: string): string[] {
  return values ?? (joined.trim() === '' ? [] : [joined]);
}

// AB#ST-025, criteria 1-2 (FR-EXP-01): the rows for export, with the header and the values the screen shows (the same text).
export function queueExportTable(rows: QueueRow[], archive: boolean): string[][] {
  const headers = archive ? ARCHIVE_COLUMNS : BASE_COLUMNS;
  return [
    headers.map((c) => c.label),
    ...rows.map((r) => {
      const base = [
        String(r.requestNumber),
        shownAlertList(r).join(', '),
        listOf(r.fainValues, r.fain).join(', '),
        listOf(r.recipientValues, r.recipient).join(', '),
        formatEtDateTime(String(r.receivedDate)),
        formatEtDateTime(String(r.dueDate)),
        String(r.owners),
      ];
      return archive
        ? [...base, String(r.decision), String(r.decisionBy), formatEtDateTime(String(r.decisionOn))]
        : base;
    }),
  ];
}

// AB#PAM-12, U-06 criterion 1 (00-shared.md, Tabs): UPPERCASE 10px bold page tabs, e.g. "ACTIVE (34)".
const TAB_BAR_STYLE: CSSProperties = { textTransform: 'uppercase', fontSize: 10, fontWeight: 700, marginBottom: 12 };
// AB#PAM-12, U-06 criterion 2 (00-shared.md, Card): the white card holding the title, the filters and the grid.
const CARD_STYLE: CSSProperties = {
  background: '#FFFFFF', borderRadius: 4, boxShadow: '0 1px 2px rgba(0,0,0,.08)', padding: 12,
};
// AB#PAM-12, U-06 criterion 2 (00-shared.md, Card): 18px semibold title in #264A64 above a 1px #E5E5E5 rule.
const CARD_TITLE_STYLE: CSSProperties = {
  fontSize: 18, fontWeight: 600, color: '#264A64', margin: '0 0 12px', paddingBottom: 8, borderBottom: '1px solid #E5E5E5',
};

// AB#R-90 (linked filters): the list filters whose choices are limited by the other picked filters.
type LinkKey =
  | 'portfolio' | 'region' | 'grantProgram' | 'programOffice' | 'recipient' | 'gsModule' | 'gms' | 'gmo' | 'alert'
  | 'decision' | 'decisionBy' | 'status' | 'returnOfFundsStatus';

// AB#R-90: the values one row gives a list filter (GMS and GMO rows carry several names).
function linkValueOf(r: QueueRow, key: LinkKey): string | string[] {
  switch (key) {
    case 'gms': return r.gms.split(', ');
    case 'gmo': return r.gmo.split(', ');
    case 'alert': return shownAlertList(r);
    case 'status': return r.pmsStatus ?? '';
    case 'returnOfFundsStatus': return r.returnOfFundsStatus ?? '';
    default: return r[key as Exclude<LinkKey, 'gms' | 'gmo' | 'alert' | 'status' | 'returnOfFundsStatus'>];
  }
}

// AB#R-90: the shared helper (linkedFilters.ts), loaded when the queue is rendered like the other helpers above.
function linkedFiltersModule(): typeof LinkedFiltersModule {
  return require('./linkedFilters');
}

export function PaymentRequestsQueue({
  rows, tab, filters, nowMs, page = 1, pageSize, sort, dir = 'asc', requestId, filterChoices,
}: {
  rows: QueueRow[];
  tab: QueueTab;
  filters: QueueFilters;
  nowMs: number;
  // AB#PAM-11, criteria 2-4 (N-02): the reference-list choices of the filters (shown even when the grid is empty).
  filterChoices?: QueueFilterChoices;
  // AB#ST-013: the page shown and its size (default 10 on this grid).
  page?: number;
  pageSize?: number;
  // AB#ST-014, FR-GRID-04: the sorted column and direction; none means the page default (queue order).
  sort?: QueueSortKey;
  dir?: 'asc' | 'desc';
  // AB#ST-010: the single request the queue was opened with (?id=), kept in the header sort links.
  requestId?: string;
}) {
  const { Pager, NoItemsMessage, defaultPageSize, pageWindow, formatCount } = pagerModule();
  // AB#ST-026, criterion 1: every filter of the queue is the shared multi-select.
  const { GridFilterSelect, FilterSearchBox, FilterIconButtons, FilterDateRange, FilterRows } = gridControlsModule();
  // AB#PAM-11, criteria 2-4 (N-02): a reference-list filter lists its reference values and the values already picked; without
  // reference values the rows on screen are the choices.
  // AB#R-90, criteria 1-4 (linked filters): the picks of the other list filters limit each list to the values of this tab's rows
  // that give at least one row. Date ranges and search are not passed, so they do not limit. A filter's own picks do not limit its
  // own list, and a picked value always stays in its list. With nothing picked every value is listed, as before.
  const tabRows = rows.filter((r) => inQueueTab(tab, r, nowMs));
  const linkPicks: Partial<Record<LinkKey, string[]>> = {
    portfolio: filters.portfolio,
    region: filters.region,
    grantProgram: filters.grantProgram,
    programOffice: filters.programOffice,
    recipient: filters.recipient,
    gsModule: filters.gsModule,
    gms: filters.gms.map(personFilterName),
    gmo: filters.gmo.map(personFilterName),
    ...(tab === 'returnOfFunds'
      ? { status: filters.status ?? [], returnOfFundsStatus: filters.returnOfFundsStatus ?? [] }
      : { alert: filters.alert }),
    ...(tab === 'archive' ? { decision: filters.decision, decisionBy: filters.decisionBy } : {}),
  };
  const linked = linkedFiltersModule().linkedFilterOptions<QueueRow, LinkKey>(tabRows, linkPicks, linkValueOf);
  const anyLinkPick = Object.values(linkPicks).some((v) => (v ?? []).length > 0);
  // AB#R-90, criterion 1: keep only the values that give at least one row with the other picks.
  const linkedList = (key: LinkKey, values: string[]): string[] => {
    if (!anyLinkPick) return values;
    const allowed = new Set(linked[key] ?? []);
    return values.filter((v) => allowed.has(v));
  };
  const choice = (key: 'portfolio' | 'region' | 'grantProgram' | 'programOffice' | 'gsModule' | 'alert', fromRows: string[]) =>
    options([...linkedList(key, filterChoices ? (filterChoices[key] as string[]) : fromRows), ...filters[key]]);
  // AB#PAM-11, criterion 6 (AC6): GMS and GMO list the grantor staff as "Name (email)", one entry per person; the value sent is that label.
  const personOptions = (key: 'gms' | 'gmo') => {
    const labels = filterChoices?.peopleLabels?.[key] ?? {};
    const names = filterChoices ? (filterChoices[key] ?? []) : rows.flatMap((r) => r[key].split(', '));
    return options([...linkedList(key, names), ...filters[key]], (v) => labels[v] ?? v);
  };
  // AB#R-66, criterion 1 (AC1): the Return of Funds count is all its rows before the filters.
  const counts = Object.fromEntries(QUEUE_TABS.map((t) => [
    t.key,
    (t.key === 'returnOfFunds' ? rows.filter((r) => inQueueTab(t.key, r, nowMs)) : queueRowsFor(rows, t.key, filters, nowMs)).length,
  ])) as Record<QueueTab, number>;
  // AB#PAM-14, U-04 G-PRQ-23 (AC2): the default sort is Received Date (ascending; descending on Archive) until a header is clicked.
  const effSort: QueueSortKey = sort ?? 'receivedDate';
  const effDir: 'asc' | 'desc' = sort === undefined ? (tab === 'archive' ? 'desc' : 'asc') : (dir ?? 'asc');
  const matching = sortQueueRows(queueRowsFor(rows, tab, filters, nowMs), effSort, effDir);
  const size = pageSize ?? defaultPageSize('paymentRequests');
  const win = pageWindow(matching.length, page, size);
  const shown = matching.slice(win.start, win.end);
  const archive = tab === 'archive';
  // AB#R-66, criterion 2 (AC2): the Return of Funds tab has its own columns and filters.
  const returnOfFunds = tab === 'returnOfFunds';
  const columns = returnOfFunds ? RETURN_OF_FUNDS_COLUMNS : archive ? ARCHIVE_COLUMNS : BASE_COLUMNS;
  // AB#R-66, criterion 2 (AC2): STATUS choices are Open, Pending and Re-opened, plus the PMS statuses on screen.
  // AB#R-90, criterion 1: the STATUS choices follow the other picked filters too.
  const statusOptions = options([...linkedList('status', [...RETURN_OF_FUNDS_DEFAULT_STATUS, ...rows.map((r) => r.pmsStatus ?? '')]), ...(filters.status ?? [])]);
  const tabLabel = QUEUE_TABS.find((t) => t.key === tab)?.label ?? '';
  // AB#ST-014, criteria 1-2: the current sort as an "order" parameter (kept by the filters, the header links and the pager).
  const order = sort === undefined ? undefined : `${sort}:${dir === 'desc' ? 'desc' : 'asc'}`;
  // AB#PAM-14, U-07 G-PRQ-02 (AC4): DUE SOON is listed only when at least one request is due soon (not counting the filters).
  const dueSoonCount = rows.filter((r) => inQueueTab('dueSoon', r, nowMs)).length;
  const shownTabs = QUEUE_TABS.filter((t) => t.key !== 'dueSoon' || dueSoonCount > 0);
  return (
    <main>
      <h1>Payment Requests Queue</h1>
      <nav id="pr-tabs" className="view-tabs" aria-label="Payment request queues" style={TAB_BAR_STYLE}>
        {/* AB#ST-015, criterion 1: tabs are shown with their live count, even when the count is 0. */}
        {shownTabs.map((t) => (
          <a
            key={t.key}
            href={queueHref(t.key, filters)}
            className={t.key === tab ? 'active' : undefined}
            aria-current={t.key === tab ? 'page' : undefined}
          >
            {`${t.label} (${counts[t.key]})`}
          </a>
        ))}
      </nav>
      <section className="card" aria-labelledby="pr-card-title" style={CARD_STYLE}>
      {/* AB#PAM-12, U-06 criterion 2: the card title sits above the filters. */}
      <h2 id="pr-card-title" style={CARD_TITLE_STYLE}>{QUEUE_CARD_TITLES[tab]}</h2>
      <form id="pr-filters" method="get" action="/payment-requests" aria-label="Filters">
        <input type="hidden" name="tab" value={tab} />
        {order !== undefined && <input type="hidden" name="order" value={order} />}
        {/* AB#ST-006, criteria 1-3 (FR-UI-02, 00-shared.md Filter bar): row one holds the search box, the first filters and,
            at its end, the Export, Saved filters and Refresh icon buttons. */}
        {/* AB#PAM-14, U-07 G-PRQ-04 (AC5, AC6): five cells per row (seven on Archive); the boxes of row two line up with row one. */}
        <FilterRows
          columns={returnOfFunds ? 6 : archive ? 7 : 5}
          cells={[
            <FilterSearchBox id="pq-keyword" value={filters.keyword?.[0] ?? ''} />,
            <GridFilterSelect multiple id="pq-portfolio" name="portfolio" label="Portfolio" selected={filters.portfolio} options={choice('portfolio', rows.map((r) => r.portfolio))} />,
            <GridFilterSelect multiple id="pq-region" name="region" label="Region" selected={filters.region} options={choice('region', rows.map((r) => r.region))} />,
            <GridFilterSelect multiple id="pq-grantProgram" name="grantProgram" label="Grant Program" selected={filters.grantProgram} options={choice('grantProgram', rows.map((r) => r.grantProgram))} />,
            <GridFilterSelect multiple id="pq-programOffice" name="programOffice" label="Program Office" selected={filters.programOffice} options={choice('programOffice', rows.map((r) => r.programOffice))} />,
            <GridFilterSelect multiple id="pq-recipient" name="recipient" label="Recipient" selected={filters.recipient} options={options([...linkedList('recipient', rows.map((r) => r.recipient)), ...filters.recipient])} />,
            <GridFilterSelect multiple id="pq-gsModule" name="gsModule" label="GMM/MGM" selected={filters.gsModule} options={choice('gsModule', rows.map((r) => r.gsModule))} />,
            <GridFilterSelect multiple search id="pq-gms" name="gms" label="GMS" selected={filters.gms} options={personOptions('gms')} />,
            <GridFilterSelect multiple search id="pq-gmo" name="gmo" label="GMO" selected={filters.gmo} options={personOptions('gmo')} />,
            // AB#R-66, criterion 2 (AC2): the Return of Funds tab has no Alert filter; its row two ends with STATUS and RETURN OF FUNDS STATUS.
            ...(returnOfFunds ? [
              <GridFilterSelect multiple search id="pq-status" name="status" label="Status" selected={filters.status ?? []} options={statusOptions} />,
              <GridFilterSelect multiple id="pq-returnOfFundsStatus" name="returnOfFundsStatus" label="Return of Funds Status" selected={filters.returnOfFundsStatus ?? []} options={linkedList('returnOfFundsStatus', RETURN_OF_FUNDS_STATUS_CHOICES).map((v) => ({ value: v, label: v }))} />,
            ] : [
              <GridFilterSelect multiple id="pq-alert" name="alert" label="Alert" selected={filters.alert} options={choice('alert', rows.flatMap((r) => paymentRequestAlertList(r)))} />,
            ]),
            ...(archive ? [
              // AB#PAM-14, U-07 G-PRQ-28 (AC10): the DECISION values are always listed, in the Appian order (not sorted).
              <GridFilterSelect multiple id="pq-decision" name="decision" label="Decision" selected={filters.decision} options={linkedList('decision', QUEUE_DECISION_CHOICES).map((v) => ({ value: v, label: v }))} />,
              <GridFilterSelect multiple id="pq-decisionBy" name="decisionBy" label="Decision By" selected={filters.decisionBy} options={options([...linkedList('decisionBy', rows.map((r) => r.decisionBy)), ...filters.decisionBy])} />,
              // AB#PAM-14, U-07 G-PRQ-27 (AC9): DECISION ON is a date range (inclusive).
              <FilterDateRange
              label="Decision On"
              fromId="pq-decisionOnFrom"
              fromName="decisionOnFrom"
              from={filters.decisionOnFrom[0] ?? ''}
              toId="pq-decisionOnTo"
              toName="decisionOnTo"
              to={filters.decisionOnTo[0] ?? ''}
            />,
            ] : []),
          ]}
          // AB#ST-006, criterion 3: the Saved filters icon opens the user's saved filters.
          // AB#ST-016, criterion 1: Refresh reloads the queue at its current URL, so the applied filters stay applied.
          // AB#PAM-14, U-07 G-PRQ-05 (AC7): no Export icon on this page; row one ends with Saved filters and Refresh.
          icons={(
            <FilterIconButtons
            idPrefix="pr"
            savedFiltersHref="/saved-filters"
            clearHref={`/payment-requests?tab=${tab}`}
            // AB#PAM-14, criterion 14 (AC14): the menu's Save Filters As… item is given for this queue too.
            saveAsHref={`/payment-requests?tab=${tab}&saveFilter=1`}
            refreshHref={queueHref(tab, filters, undefined, undefined, order, requestId)}
          />
          )}
        />
      </form>
      <div className="table-scroll" id="pr-list">
        {/* AB#ST-007, AC2: a row can be selected (one at a time, shown in #264A64). */}
        <table aria-label={tabLabel} data-selectable="true">
          <thead>
            <tr>
              {/* AB#ST-014, criteria 1-2: a header click sorts ascending, then descending; the sorted header shows an arrow. */}
              {columns.map((c) => {
                const active = c.sort === effSort;
                const next = active && effDir !== 'desc' ? 'desc' : 'asc';
                return (
                  <th
                    key={c.label}
                    scope="col"
                    className="sortable"
                    style={c.align ? { textAlign: c.align } : undefined}
                    aria-sort={active ? (effDir === 'desc' ? 'descending' : 'ascending') : 'none'}
                  >
                    <a href={queueHref(tab, filters, undefined, undefined, `${c.sort}:${next}`, requestId)} className="sort-button">
                      {c.label}
                      {/* AB#PAM-12, U-03b criterion 3 (AC3, 00-shared.md Grid): a thin arrow only on the sorted column. */}
                      {/* AB#PAM-14, U-04 G-PRQ-24 (AC1): the arrow sits at the right edge of the header cell. */}
                      {active && <span className="sort-arrow" aria-hidden="true">{effDir === 'desc' ? '↓' : '↑'}</span>}
                    </a>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              // AB#ST-009, MSG-07: a queue with no rows shows the "No items available" message in the grid.
              <tr><td colSpan={columns.length}><NoItemsMessage /></td></tr>
            ) : (
              shown.map((r) => (
                <tr key={r.id} tabIndex={0} data-selectable-row="true">
                  <td><a href={`/payment-requests/${r.id}`}>{r.requestNumber}</a></td>
                  {/* AB#R-66, criterion 2 (AC2): the Return of Funds rows have no Alerts column. */}
                  {!returnOfFunds && <td><AlertBadges alerts={paymentRequestAlertList(r)} /></td>}
                  {/* AB#ST-003, criterion 1: each FAIN opens Grant Detail and each recipient opens Recipient Detail. */}
                  {/* AB#PAM-14, U-07 G-PRQ-19 (AC13): no grant, so the cell stays empty (data-blank keeps the grid's dash off). */}
                  <td data-blank="true">
                    <ValueList values={listOf(r.fainValues, r.fain)} hrefFor={(v) => `/grant-detail?fain=${encodeURIComponent(v)}`} emptyText="" />
                  </td>
                  {/* AB#R-66, criterion 2 (AC2): Status is the PMS status. */}
                  {returnOfFunds && <td>{dashIfEmpty(r.pmsStatus)}</td>}
                  {/* AB#PAM-12, U-06 criterion 2: a request that needs routing shows a dash for Recipient and Owner(s). */}
                  <td>
                    {(r.alertTags ?? []).includes(PMT_REQ_TAGS.needsRouting)
                      ? GRID_EMPTY_DASH
                      : <ValueList values={listOf(r.recipientValues, r.recipient)} hrefFor={(v) => `/recipient-detail?name=${encodeURIComponent(v)}`} />}
                  </td>
                  <td>{formatEtDateTime(r.receivedDate) || GRID_EMPTY_DASH}</td>
                  <td>{formatEtDateTime(r.dueDate) || GRID_EMPTY_DASH}</td>
                  <td style={{ textAlign: 'right' }}>
                    {/* AB#PAM-14, U-07 G-PRQ-21 / AC14: the routed owners are listed; a hyphen shows only when there are none. */}
                    <OwnerLines owners={String(r.owners)} />
                  </td>
                  {(archive || returnOfFunds) && (
                    <>
                      {/* AB#R-66, criterion 2 (AC2): on the Return of Funds tab the Decision column is the tracking status. */}
                      <td>{dashIfEmpty(returnOfFunds ? r.returnOfFundsStatus : r.decision)}</td>
                      <td>{dashIfEmpty(r.decisionBy)}</td>
                      <td>{formatEtDateTime(r.decisionOn) || GRID_EMPTY_DASH}</td>
                    </>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
        {/* AB#ST-007, AC3 (00-shared.md, Grid): "N items" bottom right of the grid. AB#PAM-12, U-03b criterion 2 (AC2): "1 item"
            for one row. This is the only item count; the pager shows its controls without a second count. */}
        {/* AB#R-27, criterion 1 (AC1): an empty grid shows no item count; its message is in the grid. */}
        <p className="grid-count" id="pr-item-count">{matching.length > 0 && <><strong>{formatCount(matching.length)}</strong>{matching.length === 1 ? ' item' : ' items'}</>}</p>
        {/* AB#ST-013, FR-GRID-03: paging controls. */}
        <Pager
          idPrefix="pr"
          label="Payment requests pages"
          total={matching.length}
          win={win}
          showCount={false}
          pageSize={size}
          formAction="/payment-requests"
          hrefFor={(p, s) => queueHref(tab, filters, p, s, order)}
          keep={[
            ...Array.from(queueParams(tab, filters).entries()),
            ...(order === undefined ? [] : [['order', order] as [string, string]]),
          ]}
        />
      </div>
      </section>
    </main>
  );
}

// The key of the cross-tab signal written by the Payment Request Detail page (see QUEUE_CHANGE_SCRIPT).
export const QUEUE_CHANGED_KEY = 'pam:queue-changed';

// ST-011 AC1-AC3 (BR-MPA-40, BR-MPA-41): counts and lists refresh without a browser refresh.
// - AC2: a queue action (filter submit, tab or Clear Filters click, Back/Forward) loads its page in the background and
//   replaces the tab bar (with its counts), the list and the filter form, so the form matches the new URL. Every PAM
//   action ends on the Payment Request Detail page (QUEUE_CHANGE_SCRIPT): the queue refreshes when it is shown again
//   (pageshow, focus, visibility), when another tab signals a change (storage event), or on pam:action.
// - AC3: the page is also re-read every 30 seconds.
// Periodic and focus refreshes keep the filter inputs, so what the user typed is kept. A response for an older
// request is dropped; a pending form update is kept until a response is applied.
export const QUEUE_SCRIPT = `(function(){
var seq=0,needForm=false,KEY='pam:queue-changed';
function current(id){return document.getElementById(id);}
if(!current('pr-tabs')||!current('pr-list')||!window.fetch||!window.DOMParser)return;
function load(url,full){
if(full)needForm=true;
var mine=++seq;
fetch(url,{credentials:'same-origin',headers:{'Accept':'text/html'}}).then(function(r){return r.ok?r.text():null;}).then(function(html){
if(html===null||mine!==seq)return;var doc=new DOMParser().parseFromString(html,'text/html');
var ids=needForm?['pr-tabs','pr-card-title','pr-list','pr-filters']:['pr-tabs','pr-list'];
needForm=false;
// AB#ST-037, NFR-USE-07, criterion 1: keep the scroll position of the page and of the list across the replacement.
var pos={x:window.pageXOffset||0,y:window.pageYOffset||0,list:0};
var before=current('pr-list');if(before)pos.list=before.scrollTop||0;
ids.forEach(function(id){var fresh=doc.getElementById(id),cur=current(id);if(fresh&&cur){var n=document.importNode(fresh,true);cur.replaceWith(n);if(id==='pr-list')n.scrollTop=pos.list;}});
if(window.scrollTo&&(pos.x||pos.y))window.scrollTo(pos.x,pos.y);
}).catch(function(){});
}
function refresh(){load(window.location.href,false);}
function go(url){
if(window.history&&window.history.pushState)window.history.pushState(null,'',url);
load(url,true);
}
setInterval(refresh,30000);
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')refresh();});
document.addEventListener('pam:action',function(){refresh();});
document.addEventListener('submit',function(e){
var f=e.target;if(!f||f.id!=='pr-filters')return;
e.preventDefault();
var u=new URL(f.getAttribute('action')||window.location.href,window.location.href);
u.search=new URLSearchParams(new FormData(f)).toString();
go(u.href);
});
document.addEventListener('click',function(e){
var a=e.target&&e.target.closest?e.target.closest('a'):null;
if(!a||e.defaultPrevented||e.button||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
var t=current('pr-tabs');
if(!((t&&t.contains(a))||a.id==='pr-clear'))return;
e.preventDefault();go(a.href);
});
if(window.addEventListener){
window.addEventListener('popstate',function(){load(window.location.href,true);});
window.addEventListener('pageshow',function(){refresh();});
window.addEventListener('focus',function(){refresh();});
window.addEventListener('storage',function(e){if(e.key===KEY)refresh();});
}
})();`;

// ST-011 AC2: runs on the Payment Request Detail page. Every action (Approve, Reject, Cancel, Update Routing,
// Confirm Return of Funds) ends on that page after its redirect, so writing the signal here tells any open queue
// to refresh its counts and lists. Storage errors (for example, storage disabled) are ignored.
export const QUEUE_CHANGE_SCRIPT = `(function(){try{window.localStorage.setItem('pam:queue-changed',String(Date.now()));}catch(e){}})();`;
