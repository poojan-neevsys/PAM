import type { CSSProperties } from 'react';
import type { PaymentQueueRow } from './contactStore';
import type * as PagerModule from './Pager';
import type * as GridControlsModule from './gridControls';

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
export function AlertBadges({ alerts, all = false }: { alerts: readonly string[]; all?: boolean }) {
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

export type QueueTab = 'active' | 'needsRouting' | 'overdue' | 'dueSoon' | 'archive';

// AB#ST-015, criterion 1 (FR-UI-05): the queue tabs in Appian order, each with its live count.
// AB#PAM-14, U-07 G-PRQ-02 (AC3, AC4): the tabs in Appian order, ACTIVE, NEEDS ROUTING, OVERDUE, DUE SOON, ARCHIVE. The DUE SOON
// tab is listed only when at least one request is due soon (see the render below).
export const QUEUE_TABS: { key: QueueTab; label: string }[] = [
  { key: 'active', label: 'Active' },
  { key: 'needsRouting', label: 'Needs Routing' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'dueSoon', label: 'Due Soon' },
  { key: 'archive', label: 'Archive' },
];

// AB#ST-015, criterion 1: the card title shown for each tab.
// AB#PAM-14, U-07 G-PRQ-03: the Due Soon card title follows its tab.
export const QUEUE_CARD_TITLES: Record<QueueTab, string> = {
  active: 'Active Payment Requests',
  needsRouting: 'Needs Routing Payment Requests',
  overdue: 'Overdue Payment Requests',
  dueSoon: 'Due Soon Payment Requests',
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
}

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
export function inQueueTab(tab: QueueTab, r: PaymentQueueRow, nowMs: number): boolean {
  void nowMs;
  const decided = r.decision.trim() !== '';
  const tags = r.alertTags ?? [];
  switch (tab) {
    case 'archive':
      return decided;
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
export function applyQueueFilters(rows: PaymentQueueRow[], tab: QueueTab, f: QueueFilters): PaymentQueueRow[] {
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
  // AB#ST-006, criterion 1: the SEARCH text matches any of the request's shown values (case-insensitive).
  // AB#PAM-14, U-07 G-PRQ-08 (AC8): the grid values are searched too: grant fields, the decision fields and the dates as shown.
  const keyword = (want('keyword')[0] ?? '').trim().toLowerCase();
  const keywordMatch = (r: PaymentQueueRow) => keyword === '' || [
    String(r.requestNumber),
    paymentRequestAlertList(r).join(' '),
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
    anyMatch(alert, [r.alert, ...(r.alertTags ?? [])]) &&
    (tab !== 'archive' ||
      (anyMatch(decision, [r.decision]) && anyMatch(decisionBy, [r.decisionBy]) && inDateRange(r.decisionOn, decisionOnFrom, decisionOnTo))));
}

// Rows of one tab after the filters; a tab's count is the length of this list (BR-MPA-40).
export function queueRowsFor(rows: PaymentQueueRow[], tab: QueueTab, f: QueueFilters, nowMs: number): PaymentQueueRow[] {
  return applyQueueFilters(rows.filter((r) => inQueueTab(tab, r, nowMs)), tab, f);
}

export function parseQueueTab(value: string | null): QueueTab | undefined {
  return QUEUE_TABS.find((t) => t.key === value)?.key;
}

// The first tab with items; Active when none has items.
export function defaultQueueTab(rows: PaymentQueueRow[], f: QueueFilters, nowMs: number): QueueTab {
  return QUEUE_TABS.find((t) => queueRowsFor(rows, t.key, f, nowMs).length > 0)?.key ?? 'active';
}

// AB#ST-014, FR-GRID-04: the columns a header can sort by.
export const QUEUE_SORT_KEYS = [
  'requestNumber', 'alert', 'fain', 'recipient', 'receivedDate', 'dueDate', 'owners', 'decision', 'decisionBy', 'decisionOn',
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

// AB#ST-014, FR-GRID-04: the value a row sorts by. Blank values (and dates that cannot be read) give undefined, which sorts last.
function sortValueOf(r: PaymentQueueRow, key: QueueSortKey): string | number | undefined {
  const text = (v: string | undefined) => (v === undefined || v.trim() === '' ? undefined : v.trim());
  const time = (v: string | undefined) => {
    const t = v === undefined || v.trim() === '' ? NaN : Date.parse(v.trim());
    return Number.isNaN(t) ? undefined : t;
  };
  switch (key) {
    case 'requestNumber': return text(String(r.requestNumber));
    case 'alert': return text(paymentRequestAlertList(r).join(', '));
    case 'fain': return text(listOf(r.fainValues, r.fain).join(', '));
    case 'recipient': return text(listOf(r.recipientValues, r.recipient).join(', '));
    case 'receivedDate': return time(String(r.receivedDate));
    case 'dueDate': return time(String(r.dueDate));
    case 'owners': return text(String(r.owners));
    case 'decision': return text(String(r.decision));
    case 'decisionBy': return text(String(r.decisionBy));
    case 'decisionOn': return time(String(r.decisionOn));
    default: return undefined;
  }
}

// AB#ST-014, criteria 1-2: rows sorted by one column, ascending or descending. Blank values stay last in both directions.
// With no column (the page default) the rows keep the queue order.
export function sortQueueRows(rows: PaymentQueueRow[], sort: QueueSortKey | undefined, dir: 'asc' | 'desc'): PaymentQueueRow[] {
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
    if (tab === 'archive' || !ARCHIVE_FILTER_KEYS.includes(k)) {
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
    .sort((a, b) => a.localeCompare(b))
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
export function queueExportTable(rows: PaymentQueueRow[], archive: boolean): string[][] {
  const headers = archive ? ARCHIVE_COLUMNS : BASE_COLUMNS;
  return [
    headers.map((c) => c.label),
    ...rows.map((r) => {
      const base = [
        String(r.requestNumber),
        paymentRequestAlertList(r).join(', '),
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

// AB#ST-006, criteria 1-3 (00-shared.md, Filter bar): row layout and the 28px square icon buttons at the end of row one.
// AB#PAM-12, U-01b (AC1, AC2): the same grid as ReportGridControls' FILTER_ROW_STYLE (six equal boxes, then the icon column).
// AB#PAM-14, U-07 G-PRQ-04 (AC5, AC6): equal boxes in a row (5 on Active, Needs Routing and Overdue; 7 on Archive), then the
// icon column, which is the last column of row one (see FilterIconButtons). Row two has no icons, so it has no icon column.
function filterRowStyle(boxes: number, iconColumn = true): CSSProperties {
  return {
    display: 'grid',
    gridTemplateColumns: iconColumn
      ? `repeat(${boxes}, minmax(0, 1fr)) minmax(128px, max-content)`
      : `repeat(${boxes}, minmax(0, 1fr))`,
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  };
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

export function PaymentRequestsQueue({
  rows, tab, filters, nowMs, page = 1, pageSize, sort, dir = 'asc', requestId, filterChoices,
}: {
  rows: PaymentQueueRow[];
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
  const { GridFilterSelect, FilterSearchBox, FilterIconButtons, FilterDateRange } = gridControlsModule();
  // AB#PAM-11, criteria 2-4 (N-02): a reference-list filter lists its reference values and the values already picked; without
  // reference values the rows on screen are the choices.
  const choice = (key: 'portfolio' | 'region' | 'grantProgram' | 'programOffice' | 'gsModule' | 'alert', fromRows: string[]) =>
    options(filterChoices ? [...(filterChoices[key] as string[]), ...filters[key]] : fromRows);
  // AB#PAM-11, criterion 6 (AC6): GMS and GMO list the grantor staff as "Name (email)", one entry per person; the value sent is that label.
  const personOptions = (key: 'gms' | 'gmo') => {
    const labels = filterChoices?.peopleLabels?.[key] ?? {};
    const names = filterChoices ? [...(filterChoices[key] ?? []), ...filters[key]] : rows.flatMap((r) => r[key].split(', '));
    return options(names, (v) => labels[v] ?? v);
  };
  const counts = Object.fromEntries(QUEUE_TABS.map((t) => [t.key, queueRowsFor(rows, t.key, filters, nowMs).length])) as Record<QueueTab, number>;
  // AB#PAM-14, U-04 G-PRQ-23 (AC2): the default sort is Received Date (ascending; descending on Archive) until a header is clicked.
  const effSort: QueueSortKey = sort ?? 'receivedDate';
  const effDir: 'asc' | 'desc' = sort === undefined ? (tab === 'archive' ? 'desc' : 'asc') : (dir ?? 'asc');
  const matching = sortQueueRows(queueRowsFor(rows, tab, filters, nowMs), effSort, effDir);
  const size = pageSize ?? defaultPageSize('paymentRequests');
  const win = pageWindow(matching.length, page, size);
  const shown = matching.slice(win.start, win.end);
  const archive = tab === 'archive';
  const columns = archive ? ARCHIVE_COLUMNS : BASE_COLUMNS;
  const tabLabel = QUEUE_TABS.find((t) => t.key === tab)?.label ?? '';
  // AB#ST-014, criteria 1-2: the current sort as an "order" parameter (kept by the filters, the header links and the pager).
  const order = sort === undefined ? undefined : `${sort}:${dir === 'desc' ? 'desc' : 'asc'}`;
  // AB#PAM-14, U-07 G-PRQ-02 (AC4): DUE SOON is listed only when at least one request is due soon (not counting the filters).
  const dueSoonCount = rows.filter((r) => inQueueTab('dueSoon', r, nowMs)).length;
  const shownTabs = QUEUE_TABS.filter((t) => t.key !== 'dueSoon' || dueSoonCount > 0);
  // AB#PAM-14, U-07 G-PRQ-04 (AC5, AC6): row one uses five boxes (seven on Archive) and then the icons; row two has five
  // boxes (six filters on Archive) and no icon column.
  const filterRow = filterRowStyle(archive ? 7 : 5);
  const filterRowTwo = filterRowStyle(archive ? 6 : 5, false);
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
        <div className="pr-filter-row" style={filterRow}>
          <FilterSearchBox id="pq-keyword" value={filters.keyword?.[0] ?? ''} />
          <GridFilterSelect multiple id="pq-portfolio" name="portfolio" label="Portfolio" selected={filters.portfolio} options={choice('portfolio', rows.map((r) => r.portfolio))} />
          <GridFilterSelect multiple id="pq-region" name="region" label="Region" selected={filters.region} options={choice('region', rows.map((r) => r.region))} />
          <GridFilterSelect multiple id="pq-grantProgram" name="grantProgram" label="Grant Program" selected={filters.grantProgram} options={choice('grantProgram', rows.map((r) => r.grantProgram))} />
          <GridFilterSelect multiple id="pq-programOffice" name="programOffice" label="Program Office" selected={filters.programOffice} options={choice('programOffice', rows.map((r) => r.programOffice))} />
          {/* AB#ST-016, criterion 2 (docs/ui-reference/03-06-payment-requests-queue.md, Archive): the Archive tab's first row also holds
              RECIPIENT and GMM/MGM, before the icon buttons. */}
          {archive && (
            <>
              <GridFilterSelect multiple id="pq-recipient" name="recipient" label="Recipient" selected={filters.recipient} options={options(rows.map((r) => r.recipient))} />
              <GridFilterSelect multiple id="pq-gsModule" name="gsModule" label="GMM/MGM" selected={filters.gsModule} options={choice('gsModule', rows.map((r) => r.gsModule))} />
            </>
          )}
          {/* AB#ST-006, criterion 3: the Saved filters icon opens the user's saved filters.
              AB#ST-016, criterion 1: Refresh reloads the queue at its current URL, so the applied filters stay applied.
              AB#PAM-14, U-07 G-PRQ-05 (AC7): no Export icon on this page; row one ends with Saved filters and Refresh. */}
          <FilterIconButtons
            idPrefix="pr"
            savedFiltersHref="/saved-filters"
            clearHref={`/payment-requests?tab=${tab}`}
            // AB#PAM-14, criterion 14 (AC14): the menu's Save Filters As… item is given for this queue too.
            saveAsHref={`/payment-requests?tab=${tab}&saveFilter=1`}
            refreshHref={queueHref(tab, filters, undefined, undefined, order, requestId)}
            // AB#PAM-14, U-07 G-PRQ-04: the icon group takes the next free column of row one (no fixed seventh column).
            style={{ gridColumn: 'auto', gridRow: 'auto' }}
          />
        </div>
        <div className="pr-filter-row" style={filterRowTwo}>
          {/* AB#ST-016, criterion 1 (spec, Active / Needs Routing / Overdue): row two holds RECIPIENT and GMM/MGM. */}
          {!archive && (
            <>
              <GridFilterSelect multiple id="pq-recipient" name="recipient" label="Recipient" selected={filters.recipient} options={options(rows.map((r) => r.recipient))} />
              <GridFilterSelect multiple id="pq-gsModule" name="gsModule" label="GMM/MGM" selected={filters.gsModule} options={choice('gsModule', rows.map((r) => r.gsModule))} />
            </>
          )}
          <GridFilterSelect multiple search id="pq-gms" name="gms" label="GMS" selected={filters.gms} options={personOptions('gms')} />
          <GridFilterSelect multiple search id="pq-gmo" name="gmo" label="GMO" selected={filters.gmo} options={personOptions('gmo')} />
          <GridFilterSelect multiple id="pq-alert" name="alert" label="Alert" selected={filters.alert} options={choice('alert', rows.flatMap((r) => paymentRequestAlertList(r)))} />
          {archive && (
            <>
              {/* AB#PAM-14, U-07 G-PRQ-28 (AC10): the DECISION values are always listed, in the Appian order (not sorted). */}
              <GridFilterSelect multiple id="pq-decision" name="decision" label="Decision" selected={filters.decision} options={QUEUE_DECISION_CHOICES.map((v) => ({ value: v, label: v }))} />
              <GridFilterSelect multiple id="pq-decisionBy" name="decisionBy" label="Decision By" selected={filters.decisionBy} options={options(rows.map((r) => r.decisionBy))} />
              {/* AB#PAM-14, U-07 G-PRQ-27 (AC9): DECISION ON is a date range (inclusive). */}
              <FilterDateRange
                label="Decision On"
                fromId="pq-decisionOnFrom"
                fromName="decisionOnFrom"
                from={filters.decisionOnFrom[0] ?? ''}
                toId="pq-decisionOnTo"
                toName="decisionOnTo"
                to={filters.decisionOnTo[0] ?? ''}
              />
            </>
          )}
        </div>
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
                  <td><AlertBadges alerts={paymentRequestAlertList(r)} /></td>
                  {/* AB#ST-003, criterion 1: each FAIN opens Grant Detail and each recipient opens Recipient Detail. */}
                  {/* AB#PAM-14, U-07 G-PRQ-19 (AC13): no grant, so the cell stays empty (data-blank keeps the grid's dash off). */}
                  <td data-blank="true">
                    <ValueList values={listOf(r.fainValues, r.fain)} hrefFor={(v) => `/grant-detail?fain=${encodeURIComponent(v)}`} emptyText="" />
                  </td>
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
                  {archive && (
                    <>
                      <td>{dashIfEmpty(r.decision)}</td>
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
        <p className="grid-count" id="pr-item-count"><strong>{formatCount(matching.length)}</strong>{matching.length === 1 ? ' item' : ' items'}</p>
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
