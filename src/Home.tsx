import type { AssignedGrantRow, GrantProgressCounts, PaymentRequestRow } from './contactStore';
import { PMT_REQ_TAGS, paymentRequestAlertList } from './paymentRequestAlerts';
import { AlertBadges } from './PaymentRequestsQueue';
import { FilterDateRange, FilterIconButtons, FilterRows, FilterSearchBox, GridFilterSelect, MetricTile } from './gridControls';
import type { GridFilterOption } from './gridControls';
import { SaveFilterDialog } from './contactsByGrant/filterForm';
import { percentOver30Days } from './alertCards';
import { ExternalLink, FainLink, ValueLink, grantDetailHref, grantProgramHref, paymentRequestDetailHref, programOfficeHref, recipientDetailHref } from './RecordLinks';
import { MetricTrendLine } from './MetricTrend';
import { trendDaysFor } from './metricTrends';
import { appianVariance } from './alertVariance';
import { formatDisplayDate, formatDisplayDateTime } from './displayFormat';
import type { CountLevel } from './grantMetricTiles';
import { AlertCharts } from './AlertCharts';
import type { ChartItem } from './AlertCharts';
import { LOAD_MORE_STEP, LoadMore, clampLoadMoreShown } from './Pager';
import { readQuickLinks } from './quickLinks';
import { SF425_REPORT_TILES } from './alertCatalogue';
import type { MyPamActivityRow } from './userActivity';

export type HomeSortKey =
  | 'fain' | 'alerts' | 'recipient' | 'portfolio' | 'grantProgram' | 'programOffice' | 'gmo' | 'budgetPeriodEnd' | 'projectPeriodEnd';

// AB#PAM-14, G-HOME-17 / G-HOME-18 (AC6, AC8): every list filter holds the values picked (none = not applied). Values inside
// one filter combine with OR on the server; different filters combine with AND.
export interface HomeFilters {
  q: string;
  portfolio: string[];
  region: string[];
  grantProgram: string[];
  programOffice: string[];
  recipient: string[];
  gmo: string[];
  // AB#PAM-15, G-HOME-30 (AC2, AC3): each end date filter is a FROM and TO date (yyyy-mm-dd, either may be empty).
  budgetEndFrom: string;
  budgetEndTo: string;
  projectEndFrom: string;
  projectEndTo: string;
  noteTag: string[];
  alert: string[];
}

// AB#PAM-14, G-HOME-18: a filter's values go in the query string as repeated parameters (one per value); the keyword is q.
// `skip` leaves one filter out (the chart and alert links replace the alert filter).
function filterParams(filters: HomeFilters, skip?: keyof HomeFilters): URLSearchParams {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(filters) as [keyof HomeFilters, string | string[]][]) {
    if (k === skip) continue;
    for (const x of Array.isArray(v) ? v : [v]) if (x !== '') p.append(k, x);
  }
  return p;
}

export interface HomeProps {
  assignedCount: number;
  // Every payment request assigned to the user; the panel shows the 3 most recent.
  paymentRequests: PaymentRequestRow[];
  // Number of grants a PAM note was just added to (after a note submission).
  noted?: number;
  noteError?: string;
  // AB#ST-005, BR-MET-01: count of grants per alert item N days ago (keyed by item label). When given, the
  // metric tile line shows the trend; items without an earlier count show only the count.
  earlierCounts?: Record<string, number>;
  // Every grant assigned to the user (options and metrics); `grants` is the filtered, sorted subset.
  allGrants: AssignedGrantRow[];
  grants: AssignedGrantRow[];
  filters: HomeFilters;
  sort: HomeSortKey;
  dir: 'asc' | 'desc';
  // AB#ST-013, AC4: rows shown so far in My Assigned Grants (one step of 20 at first); Load More adds rows in steps.
  grantLimit?: number;
  // AB#ST-017, criterion 1 (NFR-PRF-05): the exact total of My Assigned Grants after the grid filters. `grants` is then the
  // server's page of that total (the first grantLimit rows).
  grantTotal?: number;
  // AB#ST-013, AC4: rows shown so far in the payment requests panel (3 at first); Load More adds rows in steps.
  paymentRequestLimit?: number;
  // AB#ST-017, criterion 1 (NFR-PRF-05): the payment request rows of the panel, oldest first, as the server paged them
  // (the first paymentRequestLimit rows). paymentRequests stays the full list (the alert cards count it).
  paymentRequestRows?: PaymentRequestRow[];
  // AB#ST-002, criterion 2 (FR-HOME-02, PERM-01): My Assigned Payment Requests is shown only to the payment approval
  // feature group (FEATURE_MPA); the server sets this, and the panel is left out otherwise.
  showPaymentRequests?: boolean;
  // AB#ST-003, criterion 1 (FR-HOME-03, BR-MET-04): the four Grant Progress tile counts for the user's grants.
  grantProgress?: GrantProgressCounts;
  // AB#ST-007, criterion 1 (FR-HOME-07): the user's own recent PAM actions, newest first, each with a link to its record.
  myActivity?: MyPamActivityRow[];
  // AB#ST-064, criterion 1 (UAT-03): the same day's Appian Test count per alert item (keyed by item label). When an item has
  // no count, its tile says no Appian Test count is loaded.
  appianCounts?: Record<string, number>;
  // AB#PAM-14, U-06.1 (AC6, G-HOME-12): the Save Filters As… dialog is open (?saveFilter=1).
  saveOpen?: boolean;
  // AB#PAM-14, U-06.1 (G-HOME-12): the result of the last save ("saved", or the refused name).
  saveState?: 'saved' | 'saveError' | 'duplicate';
  // AB#PAM-15, G-HOME-20 / G-HOME-27 (AC2, AC3): the full value list of each filter (not only the values on the user's grants).
  filterLists?: Partial<Record<'portfolio' | 'region' | 'gmo' | 'grantProgram' | 'programOffice' | 'alert' | 'noteTag', string[]>>;
}

// AB#ST-003, criterion 1: the four Grant Progress tiles in their 2x2 order.
export const GRANT_PROGRESS_TILES: { key: keyof GrantProgressCounts; label: string }[] = [
  { key: 'paasCompleted', label: 'PAAs Completed' },
  { key: 'nccsCompleted', label: 'NCCs Completed' },
  { key: 'sf425Completed', label: 'SF-425s Completed' },
  { key: 'ueisRenewed', label: 'UEIs Renewed' },
];

// AB#ST-006, criteria 1-2 (FR-HOME-06): Quick Links, with URLs from pam.quickLinks (see quickLinks.ts).
export const QUICK_LINKS = readQuickLinks();

// AB#ST-004, criterion 1 (FR-HOME-04): one alert card per alert family, in this order. Counts are grants with an active
// alert of the listed type. The optional cards are shown only when the user has an alerted grant in them.
// Assumption: the alert names of Assignments and Carryover & Closeout are not in the repository; the names here are assumed.
// AB#ST-037, criterion 1 (BR-MET-03): the Drawdown and SF-425 cards state the level they count at (grant).
// AB#ST-014, AC1 (01-home-dashboard.md): the Drawdowns, Amendments (PAA) and SF-425s cards, in this order, with the spec's
// alert lists. The SF-425 items are the four SF-425 catalogue alerts; each is shown under its report tile name
// (Submissions Overdue, Submissions Overdue 14+ Days, Approvals Overdue, Approvals Overdue 14+ Days).
export const METRIC_CARDS: { title: string; icon: string; items: string[]; optional?: boolean; level?: CountLevel }[] = [
  // AB#PAM-14, U-06.4 (AC5, AC9, G-HOME-40, G-HOME-44): icon names drawn by CardIcon; UEI rows in the Appian order.
  { title: 'Drawdowns', icon: 'banknote', items: ['No Drawdown 90 Days', 'No Drawdown 120 Days', 'No Drawdown 180+ Days', 'Full Drawdown 120 Days'], level: 'grant' },
  { title: 'Amendments (PAA)', icon: 'doc-dollar', items:['PAA Active 45+ Days', 'PAA Active 1+ Year', 'NCC 90 Days Until Close', 'NCC 30 Days Until Close'] },
  { title: 'SF-425s', icon: 'doc-lines', items: SF425_REPORT_TILES.map((t) => t.alert), level: 'grant' },
  { title: 'UEIs', icon: 'id-card', items: ['UEI Expired', 'UEI Exp 120 Days', 'UEI Exp 60 Days', 'UEI Exp 30 Days'] },
  { title: 'Assignments', icon: 'flag', items: ['No GMS', 'No GMO'], optional: true },
  { title: 'Carryover & Closeout', icon: 'refresh', items: ['Closeout Ready'], optional: true },
];

// AB#PAM-14, U-06.4 (AC5, G-HOME-40): the large navy solid icon of an alert card. Each icon is drawn in currentColor.
function CardIcon({ name }: { name: string }) {
  return (
    <svg aria-hidden="true" focusable="false" width="56" height="56" viewBox="0 0 48 48" style={{ color: '#264A64', display: 'block', margin: '0 auto 8px' }}>
      {name === 'banknote' && (
        <>
          <rect x="1" y="11" width="46" height="26" rx="2" fill="currentColor" />
          <circle cx="24" cy="24" r="6" fill="#FFFFFF" />
          <circle cx="7" cy="24" r="2" fill="#FFFFFF" />
          <circle cx="41" cy="24" r="2" fill="#FFFFFF" />
        </>
      )}
      {name === 'doc-dollar' && (
        <>
          <path d="M10 2h20l10 10v34H10z" fill="currentColor" />
          <text x="24" y="38" textAnchor="middle" fontSize="24" fontWeight="700" fill="#FFFFFF">$</text>
        </>
      )}
      {name === 'doc-lines' && (
        <>
          <path d="M10 2h20l10 10v34H10z" fill="currentColor" />
          <rect x="15" y="18" width="18" height="3" fill="#FFFFFF" />
          <rect x="15" y="24" width="18" height="3" fill="#FFFFFF" />
          <rect x="15" y="30" width="18" height="3" fill="#FFFFFF" />
          <rect x="15" y="36" width="12" height="3" fill="#FFFFFF" />
        </>
      )}
      {name === 'id-card' && (
        <>
          <rect x="2" y="8" width="44" height="32" rx="3" fill="currentColor" />
          <circle cx="15" cy="22" r="5" fill="#FFFFFF" />
          <rect x="25" y="18" width="18" height="3" fill="#FFFFFF" />
          <rect x="25" y="24" width="18" height="3" fill="#FFFFFF" />
          <rect x="8" y="32" width="32" height="3" fill="#FFFFFF" />
        </>
      )}
      {name === 'flag' && (
        <>
          <rect x="8" y="2" width="4" height="44" fill="currentColor" />
          <path d="M12 4h30l-7 11 7 11H12z" fill="currentColor" />
        </>
      )}
      {name === 'refresh' && (
        <>
          <path d="M38 24a14 14 0 1 1-4.1-9.9" fill="none" stroke="currentColor" strokeWidth="5" />
          <polygon points="30,6 44,8 40,20" fill="currentColor" />
        </>
      )}
      {name === 'check' && (
        <>
          <circle cx="24" cy="24" r="22" fill="currentColor" />
          <path d="M13 25l7 7 14-15" fill="none" stroke="#FFFFFF" strokeWidth="4" />
        </>
      )}
    </svg>
  );
}

// AB#ST-004, criterion 1 (FR-HOME-04): the Payment Requests card, from the payment request alert tags (BR-MPA-70).
// It is shown only when the user has an alerted payment request.
const PAYMENT_REQUEST_CARD: { title: string; icon: string; items: readonly string[] } = {
  title: 'Payment Requests',
  icon: 'check',
  items: [PMT_REQ_TAGS.needsRouting, PMT_REQ_TAGS.overdue, PMT_REQ_TAGS.dueSoon, PMT_REQ_TAGS.pending],
};

// AB#ST-014, AC1: the text shown for an alert card item. SF-425 alerts show their report tile name; other items show as they are.
const cardItemLabel = (item: string): string => SF425_REPORT_TILES.find((t) => t.alert === item)?.tile ?? item;

// AB#ST-004, criteria 1-3: one rendered alert card (its family, counts and sub-count labels).
interface AlertCardView {
  title: string;
  icon: string;
  items: readonly string[];
  optional: boolean;
  level?: CountLevel;
  total: number;
  over: number;
  countOf: (label: string) => number;
}

// AB#ST-006, criterion 2: the story's example chart segment; always charted, even with no grants carrying it.
export const UEI_EXPIRED_ALERT = 'UEI Expired';

// AB#ST-005, AC1 (FR-HOME-05): the columns of My Assigned Grants, in this order.
const COLUMNS: { key: HomeSortKey; label: string }[] = [
  { key: 'fain', label: 'FAIN' },
  { key: 'alerts', label: 'Alerts' },
  { key: 'recipient', label: 'Recipient' },
  { key: 'grantProgram', label: 'Grant Program' },
  { key: 'programOffice', label: 'Program Office' },
  { key: 'gmo', label: 'GMM/MGM' },
  { key: 'budgetPeriodEnd', label: 'Budget Period End Date' },
  { key: 'projectPeriodEnd', label: 'Project Period End Date' },
];

// AB#ST-002, criterion 1: oldest first by received date (ISO yyyy-mm-dd), then request number.
export function sortOldestFirst(rows: PaymentRequestRow[]): PaymentRequestRow[] {
  return [...rows].sort((a, b) => a.receivedDate.localeCompare(b.receivedDate) || a.requestNumber.localeCompare(b.requestNumber));
}

export function PaymentRequestRows({ rows }: { rows: PaymentRequestRow[] }) {
  return (
    <>
      {/* AB#PAM-14, U-04 G-HOME-03 (AC3): empty grid body shows a centred "No items available" with no count. */}
      {rows.length === 0 ? (
        <tr data-home-empty="true">
          <td colSpan={6} className="grid-empty">No items available</td>
        </tr>
      ) : (
        rows.map((r) => (
          <tr key={r.id}>
            {/* AB#ST-003, criterion 1: the Request ID opens Payment Request Detail; FAIN and recipient open their records. */}
            <td><a href={paymentRequestDetailHref(r.id)}>{r.requestNumber}</a></td>
            <td><AlertBadges alerts={paymentRequestAlertList(r)} /></td>
            {/* AB#R-68, criterion 1: each FAIN of the request is its own line, linked to its grant. */}
            <td>
              {(r.fainValues ?? [r.fain]).filter((f) => f.trim() !== '').map((f, i) => (
                <span key={`${i}-${f}`} style={{ display: 'block' }}><FainLink fain={f} /></span>
              ))}
            </td>
            <td><ValueLink href={recipientDetailHref(r.recipient)} value={r.recipient} /></td>
            {/* AB#PAM-12, criterion 3: dates show as M/D/YYYY. */}
            <td>{formatDisplayDate(r.receivedDate)}</td>
            <td>{formatDisplayDate(r.dueDate)}</td>
          </tr>
        ))
      )}
    </>
  );
}

// Full list reached from "See All".
export function PaymentRequestsPage({ rows }: { rows: PaymentRequestRow[] }) {
  return (
    <main>
      <h1>{`My Assigned Payment Requests (${rows.length})`}</h1>
      <table>
        <thead>
          <tr>
            <th scope="col">Request ID</th>
            <th scope="col">Alerts</th>
            <th scope="col">FAIN</th>
            <th scope="col">Recipient</th>
            <th scope="col">Received Date</th>
            <th scope="col">Due Date</th>
          </tr>
        </thead>
        <tbody><PaymentRequestRows rows={rows} /></tbody>
      </table>
      <a href="/home">Back to Home</a>
    </main>
  );
}

function uniq(vals: string[]): string[] {
  return [...new Set(vals.filter((v) => v !== ''))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

// AB#ST-026, criterion 1: the filter options of a Home filter (the values as their own labels).
function homeOptions(values: string[]): GridFilterOption[] {
  return values.map((v) => ({ value: v, label: v }));
}

// AB#PAM-15, G-HOME-20 (AC2): the choices of a filter are its full value list, plus any value on the user's grants that the list lacks.
// The full list keeps its own (Appian) order; a value only on the user's grants is added after it.
function listOptions(listed: string[] | undefined, fromGrants: string[]): GridFilterOption[] {
  const values = (listed ?? []).filter((v) => v !== '');
  for (const v of uniq(fromGrants)) if (!values.includes(v)) values.push(v);
  return homeOptions(values);
}

const TOP_NAV: { href: string; label: string }[] = [
  { href: '/home', label: 'Home' },
  { href: '/grants', label: 'Grants' },
  { href: '/recipients', label: 'Recipients' },
  { href: '/', label: 'Contacts' },
  { href: '/home', label: 'Reports' },
];

export function HomePage({
  assignedCount, paymentRequests, noted, noteError, earlierCounts, allGrants, grants, filters,
  // AB#PAM-14, U-06.4 (AC2, G-HOME-32): My Assigned Grants is sorted by Project Period End Date, descending, by default.
  sort = 'projectPeriodEnd', dir = 'desc', showNav = true, grantLimit = LOAD_MORE_STEP, paymentRequestLimit = 3,
  showPaymentRequests = true, grantProgress = { paasCompleted: 0, nccsCompleted: 0, sf425Completed: 0, ueisRenewed: 0 },
  myActivity = [], grantTotal, paymentRequestRows, appianCounts, saveOpen = false, saveState, filterLists = {},
}: Omit<HomeProps, 'sort' | 'dir'> & { sort?: HomeSortKey; dir?: 'asc' | 'desc'; showNav?: boolean }) {
  // AB#PAM-14, U-06.1 (AC6, G-HOME-12): the Save Filters As… link and its dialog return to this grid with its filters and sort.
  const homeReturnTo = (() => {
    const p = filterParams(filters);
    p.set('order', `${sort}:${dir}`);
    return `/home?${p.toString()}`;
  })();
  // AB#ST-005, AC4: a UEI tile reads pam.metrics.trendDays.uei (80 days by default); every other tile uses 30 days.
  const tileTrendDays = (item: string): number => trendDaysFor(/\bUEI\b/i.test(item) ? 'uei' : 'default');
  // AB#ST-002, criterion 1: oldest first by received date (ISO yyyy-mm-dd), then request number; show 3 at first
  // (AB#ST-013, AC4: then Load More).
  // AB#ST-017, criterion 2 (NFR-PRF-05): the panel shows at most 500 rows; the server's page is used when given.
  const prTotal = paymentRequests.length;
  const prShown = clampLoadMoreShown(paymentRequestLimit, prTotal);
  const oldestFirst = paymentRequestRows ?? sortOldestFirst(paymentRequests).slice(0, prShown);
  const sortAttr = (key: HomeSortKey) => (sort === key ? (dir === 'asc' ? 'ascending' : 'descending') : undefined);
  const sortHref = (key: HomeSortKey) => {
    const p = filterParams(filters);
    p.set('order', `${key}:${sort === key && dir === 'asc' ? 'desc' : 'asc'}`);
    return `/home?${p.toString()}`;
  };
  // AB#ST-013, AC4: My Assigned Grants is a Load More list: it shows grantLimit rows (stopping at the total).
  // AB#ST-017, criteria 1-2 (NFR-PRF-05): the exact total comes from the server; the rows shown are capped at the total and 500.
  const gridTotal = grantTotal ?? grants.length;
  const grantShown = clampLoadMoreShown(grantLimit, gridTotal);
  const shownGrants = grants.slice(0, grantShown);
  const gridParams = (): URLSearchParams => {
    const p = filterParams(filters);
    p.set('order', `${sort}:${dir}`);
    // AB#ST-013, AC4: each Load More link keeps the rows the other list has loaded, so neither list resets.
    p.set('prLimit', String(paymentRequestLimit));
    p.set('grantLimit', String(grantShown));
    return p;
  };
  const alertTypes = uniq(allGrants.flatMap((g) => g.alerts));
  // AB#ST-006, criteria 1-3: chart values count every assigned grant, so they do not move with the grid filter.
  // A segment links to the grid filtered to its alert; a segment whose alert is already the filter clears it.
  // Chart segments: every metric-card alert, the UEI Expired alert (the story's example), then any other alert on an
  // assigned grant. Each value counts the assigned grants carrying that alert.
  const chartLabels: string[] = [];
  for (const label of [...METRIC_CARDS.flatMap((c) => c.items), UEI_EXPIRED_ALERT, ...alertTypes]) {
    if (label !== '' && !chartLabels.includes(label)) chartLabels.push(label);
  }
  const chartItems: ChartItem[] = chartLabels.map((label) => {
    const selected = filters.alert.includes(label);
    const p = filterParams(filters, 'alert');
    if (!selected) p.set('alert', label);
    p.set('order', `${sort}:${dir}`);
    return {
      label,
      value: allGrants.filter((g) => g.alerts.includes(label)).length,
      href: `/home?${p.toString()}`,
      selected,
    };
  });
  // AB#ST-004, criteria 1-3 (FR-HOME-04, BR-MET-05): the alert cards. A sub-count links to My Assigned Grants filtered to its alert.
  const alertHref = (label: string): string => {
    const p = filterParams(filters, 'alert');
    p.set('alert', label);
    p.set('order', `${sort}:${dir}`);
    return `/home?${p.toString()}`;
  };
  const today = new Date();
  // Payment Requests card: per grant (FAIN) the alerts of its alerted payment requests, each dated from the request's received date.
  // Assumption: a payment request alert is active from the request's received date.
  const prByFain = new Map<string, { alerts: string[]; alertSince: Record<string, string> }>();
  if (showPaymentRequests) {
    for (const r of paymentRequests) {
      const tags = paymentRequestAlertList(r).filter((a) => PAYMENT_REQUEST_CARD.items.includes(a));
      if (tags.length === 0) continue;
      // AB#R-68, criterion 3: the alert shows on each grant of the request.
      for (const fain of (r.fainValues ?? [r.fain]).filter((f) => f.trim() !== '')) {
        const item = prByFain.get(fain) ?? { alerts: [], alertSince: {} };
        for (const t of tags) {
          if (!item.alerts.includes(t)) item.alerts.push(t);
          if (item.alertSince[t] === undefined || r.receivedDate < item.alertSince[t]) item.alertSince[t] = r.receivedDate;
        }
        prByFain.set(fain, item);
      }
    }
  }
  const prItems = [...prByFain.values()];
  // AB#ST-004, criteria 1-2 (FR-HOME-04, BR-MET-05): the cards count every assigned grant (allGrants), so the grid filter
  // does not change them. An optional card is shown only when the user has an alerted grant or request in it.
  const grantCount = (label: string): number => allGrants.filter((g) => g.alerts.includes(label)).length;
  const alertCards: AlertCardView[] = [
    ...METRIC_CARDS.map((c): AlertCardView => ({
      title: c.title,
      icon: c.icon,
      items: c.items,
      optional: c.optional === true,
      level: c.level,
      total: allGrants.filter((g) => g.alerts.some((a) => c.items.includes(a))).length,
      over: percentOver30Days(allGrants, c.items, today),
      countOf: grantCount,
    })),
    {
      title: PAYMENT_REQUEST_CARD.title,
      icon: PAYMENT_REQUEST_CARD.icon,
      items: PAYMENT_REQUEST_CARD.items,
      optional: true,
      total: prItems.length,
      over: percentOver30Days(prItems, PAYMENT_REQUEST_CARD.items, today),
      countOf: (label: string): number => prItems.filter((i) => i.alerts.includes(label)).length,
    },
  ].filter((c) => !c.optional || c.total > 0);
  return (
    <main className="home">
      {showNav && (
        <nav className="topnav" aria-label="Top">
          {TOP_NAV.map((n) => (
            <a key={n.label} href={n.href} aria-current={n.label === 'Home' ? 'page' : undefined}>{n.label}</a>
          ))}
        </nav>
      )}
      <h1>Home</h1>
      {/* AB#ST-001, AC1 (FR-HOME-01, MSG-05): the header counts the grants assigned to the signed-in user. */}
      {/* AB#PAM-14, U-05 G-HOME-01 (AC11, AC12): navy info-circle icon, then the line with the count in bold. */}
      <p className="home-info">
        <svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 16 16">
          <circle cx="8" cy="8" r="8" fill="#264A64" />
          <circle cx="8" cy="4.5" r="1.3" fill="#FFFFFF" />
          <rect x="7" y="7" width="2" height="5" fill="#FFFFFF" />
        </svg>
        <span>The metrics below are based on the <strong>{assignedCount} Grants</strong> that have been assigned to you.</span>
      </p>
      {/* AB#PAM-14, U-05 G-HOME-38 (AC19): left column about 70%, right column about 28%. */}
      <div className="home-cols" style={{ display: 'flex', gap: 24, alignItems: 'flex-start' }}>
        <div className="home-left" style={{ flex: '70 1 0', minWidth: 0 }}>
          {/* AB#PAM-12, criterion 1 (01-home-dashboard.md): My Assigned Payment Requests sits first, on the left. */}
          {/* AB#ST-002, criteria 1-3 (FR-HOME-02): the panel is shown only to the payment approval feature group. */}
          {showPaymentRequests && (
            <section aria-labelledby="pr-h">
              {/* AB#PAM-14, U-05 G-HOME-02 (AC13): the title has no count. */}
              <h2 id="pr-h">My Assigned Payment Requests</h2>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Request ID</th>
                    <th scope="col">Alerts</th>
                    <th scope="col">FAIN</th>
                    <th scope="col">Recipient</th>
                    <th scope="col">Received Date</th>
                    <th scope="col">Due Date</th>
                  </tr>
                </thead>
                <tbody>
                  <PaymentRequestRows rows={oldestFirst} />
                </tbody>
              </table>
              {/* AB#ST-013, AC4: Load More adds payment request rows in steps and stops at 500 with the message. */}
              <LoadMore
                idPrefix="home-pr"
                shown={prShown}
                total={paymentRequests.length}
                hrefFor={(n) => {
                  const p = gridParams();
                  p.set('prLimit', String(n));
                  return `/home?${p.toString()}`;
                }}
              />
              {/* AB#ST-002, criterion 3: "See All" opens the Payment Requests queue (FR-MPA-03). */}
              {/* AB#ST-013, criterion 1: "See All" is a centred, underlined link under the grid (01-home-dashboard.md). */}
              {/* AB#PAM-14, U-05 G-HOME-04 (AC14): dark text with a dotted underline, centred. */}
              <p style={{ textAlign: 'center' }}><a href="/payment-requests" className="see-all-link">See All</a></p>
            </section>
          )}

          <section aria-labelledby="ag-h">
            {/* AB#ST-013, criterion 2 (FR-UI-04, 01-home-dashboard.md): the card title "My Assigned Grants" with the
                "Add PAM Note to Selected Grants" button on the title line, on the right. The button submits the note form below. */}
            {/* AB#PAM-14, U-05 G-HOME-06 and G-HOME-05 (AC15, AC16): one rule under the whole title line, with the grey button at its right end. */}
            <div className="home-card-head">
              <h2 id="ag-h">My Assigned Grants</h2>
              {/* AB#PAM-12, criterion 3 (AC3): the button opens the Add PAM Note dialog; it is enabled once a grant is selected. */}
              <button type="button" id="home-note" className="btn-pam-note" disabled>Add PAM Note to Selected Grants</button>
            </div>
            {/* AB#PAM-14, U-06.1 (AC1-AC4, G-HOME-07/08): the filter block is four equal columns that line up across rows; row one's
                fourth column is followed by the icon buttons (fifth column). Rows two and three fill the same four columns. */}
            <form method="get" action="/home" aria-label="Filters">
              {/* AB#ST-006, criteria 1-3 (FR-UI-02, 00-shared.md Filter bar): row one holds the search box (SEARCH button), the
                  filter boxes and, at its end, the Export, Saved filters and Refresh icon buttons. */}
              {/* AB#ST-011, criterion 1 (FR-GRID-01): keyword search box and its placeholder. */}
              {/* AB#ST-013, criterion 2 (01-home-dashboard.md): filters in the spec order. Row 1: Search, PORTFOLIO, REGION,
                  GRANT PROGRAM, then the icon buttons. Row 2: PROGRAM OFFICE, GMM/MGM, BUDGET PERIOD END DATE, PROJECT END DATE.
                  Row 3: NOTE TAG, ALERT. */}
              <FilterRows
                columns={4}
                cells={[
                  <FilterSearchBox id="h-q" name="q" value={filters.q} />,
                  <GridFilterSelect id="h-portfolio" name="portfolio" label="Portfolio" multiple selected={filters.portfolio} options={listOptions(filterLists.portfolio, allGrants.map((g) => g.portfolio))} />,
                  <GridFilterSelect id="h-region" name="region" label="Region" multiple selected={filters.region} options={listOptions(filterLists.region, allGrants.map((g) => g.region))} />,
                  <GridFilterSelect id="h-grantProgram" name="grantProgram" label="Grant Program" multiple search selected={filters.grantProgram} options={listOptions(filterLists.grantProgram, allGrants.map((g) => g.grantProgram))} />,
                  <GridFilterSelect id="h-programOffice" name="programOffice" label="Program Office" multiple search selected={filters.programOffice} options={listOptions(filterLists.programOffice, allGrants.map((g) => g.programOffice))} />,
                  // AB#PAM-15, G-HOME-26 (AC1): GMM/MGM lists the GS module values of the grants.
                  <GridFilterSelect id="h-gmo" name="gmo" label="GMM/MGM" multiple selected={filters.gmo} options={listOptions(filterLists.gmo, allGrants.map((g) => g.gsModule))} />,
                  // AB#PAM-15, G-HOME-30 (AC2, AC3): the end dates use the shared date range filter (FROM and TO, either may be empty).
                  <FilterDateRange label="Budget Period End Date" fromId="h-budgetEndFrom" fromName="budgetEndFrom" from={filters.budgetEndFrom} toId="h-budgetEndTo" toName="budgetEndTo" to={filters.budgetEndTo} />,
                  <FilterDateRange label="Project End Date" fromId="h-projectEndFrom" fromName="projectEndFrom" from={filters.projectEndFrom} toId="h-projectEndTo" toName="projectEndTo" to={filters.projectEndTo} />,
                  <GridFilterSelect id="h-noteTag" name="noteTag" label="Note Tag" multiple search selected={filters.noteTag} options={listOptions(filterLists.noteTag, allGrants.flatMap((g) => g.noteTags))} />,
                  <GridFilterSelect id="h-alert" name="alert" label="Alert" multiple search selected={filters.alert} options={listOptions(filterLists.alert, alertTypes)} />,
                ]}
                icons={(
                  <FilterIconButtons
                    idPrefix="home"
                    exportHref={`/home/export?${gridParams().toString()}`}
                    exportLabel="Export"
                    savedFiltersHref="/saved-filters?grid=my-assigned-grants"
                    clearHref="/home"
                    saveAsHref={`${homeReturnTo}&saveFilter=1`}
                    refreshHref={`/home?${gridParams().toString()}`}
                  />
                )}
              />
            </form>
            {/* AB#PAM-14, U-06.1 (AC6, G-HOME-12): the result of the last save, and the Save Filters As… dialog (?saveFilter=1). */}
            {saveState === 'saved' && <p role="status">Filter saved.</p>}
            {saveOpen && (
              <SaveFilterDialog
                returnTo={homeReturnTo}
                notice={saveState === 'saveError' || saveState === 'duplicate' ? saveState : undefined}
              />
            )}
            <div className="table-scroll">
              <table id="home-grants" data-checkbox-grid="true">
                <thead>
                  <tr>
                    {/* AB#PAM-14, U-06.4 (AC1, G-HOME-31): the select-all checkbox starts the header row, before FAIN. */}
                    <th scope="col"><input type="checkbox" id="home-select-all" aria-label="Select all grants" /></th>
                    {COLUMNS.map((c) => (
                      <th key={c.key} scope="col" aria-sort={sortAttr(c.key)}>
                        {/* AB#PAM-14, U-06.4 (AC3, G-HOME-33): the sorted header shows a thin arrow left of its label. */}
                        <a href={sortHref(c.key)}>{sort === c.key && <span aria-hidden="true" style={{ marginRight: 4, fontWeight: 300 }}>{dir === 'asc' ? '↑' : '↓'}</span>}{c.label}</a>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {/* AB#PAM-14, U-04 G-HOME-34 (AC3): empty grid body shows a centred "No items available" with no count. */}
                  {gridTotal === 0 ? (
                    <tr data-home-empty="true">
                      <td colSpan={9} className="grid-empty">No items available</td>
                    </tr>
                  ) : (
                    shownGrants.map((g) => (
                      <tr key={g.id}>
                        <td><input type="checkbox" name="sel" value={g.id} form="home-note-form" aria-label={`Select ${g.fain}`} /></td>
                        {/* AB#ST-003, criteria 1-2: FAIN, recipient, Grant Program and Program Office open their record pages. */}
                        <td><ValueLink href={grantDetailHref(g.id)} value={g.fain} /></td>
                        {/* AB#ST-025, AC1 (NFR-USE-03): each alert badge takes its colour from the alert tag table (BR-ALR-02). */}
                        <td><AlertBadges alerts={g.alerts} /></td>
                        <td><ValueLink href={recipientDetailHref(g.recipient)} value={g.recipient} /></td>
                        {/* AB#ST-003, criterion 2 (FR-GEN-09): each Portfolio, Grant Program and Program Office value opens its own record. */}
                        <td><ValueLink href={grantProgramHref(g.grantProgram)} value={g.grantProgram} /></td>
                        <td><ValueLink href={programOfficeHref(g.programOffice)} value={g.programOffice} /></td>
                        {/* AB#PAM-12, criterion 3: the GMM/MGM column shows the grant's GS module. */}
                        <td>{g.gsModule}</td>
                        <td>{formatDisplayDate(g.budgetPeriodEnd)}</td>
                        <td>{formatDisplayDate(g.projectPeriodEnd)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {/* AB#ST-013, AC4: Load More adds grant rows in steps and stops at 500 with the message. */}
            {/* AB#PAM-14, U-04 G-HOME-36 (AC3): no pager count text under the grid; only the footer bar. */}
            <LoadMore
              idPrefix="home-ag"
              shown={grantShown}
              total={gridTotal}
              hrefFor={(n) => {
                const p = gridParams();
                p.set('grantLimit', String(n));
                return `/home?${p.toString()}`;
              }}
            />
            {noted !== undefined && <p role="status">PAM note added to {noted} grant(s).</p>}
            {noteError && <p role="alert">{noteError}</p>}
            {/* AB#PAM-12, criterion 3 (AC3): the note form sits in a dialog. The selected grant checkboxes above still submit
                with it through their form attribute. */}
            <dialog id="home-note-dialog" aria-labelledby="home-note-title">
              <h2 id="home-note-title">Add PAM Note</h2>
              <form id="home-note-form" method="post" action="/home/note">
                <p>
                  <label htmlFor="h-note">PAM note</label>
                  <br />
                  <textarea id="h-note" name="note" maxLength={2000} rows={3} cols={50} />
                </p>
                <p>
                  <label htmlFor="h-tag">Note tag (optional)</label>
                  <br />
                  <input id="h-tag" name="tag" maxLength={50} />
                </p>
                <p>
                  <button type="button" id="home-note-cancel" className="btn-secondary">Cancel</button>{' '}
                  <button type="submit">Add PAM Note</button>
                </p>
              </form>
            </dialog>
          </section>

          {/* AB#PAM-12, criterion 2 (01-home-dashboard.md): Grant Progress and the alert charts sit below the assigned work. */}
          {/* AB#ST-003, criterion 1 (FR-HOME-03, BR-MET-04): Grant Progress (Last 30 Days), a 2x2 tile block of the user's grants. */}
          <section aria-labelledby="gp-h">
            <h2 id="gp-h">Grant Progress (Last 30 Days)</h2>
            <ul style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, listStyle: 'none', padding: 0 }}>
              {GRANT_PROGRESS_TILES.map((t) => (
                <MetricTile key={t.key} label={t.label} value={grantProgress[t.key]} />
              ))}
            </ul>
          </section>
          <AlertCharts items={chartItems} />
        </div>

        {/* AB#PAM-14, U-05 G-HOME-38 (AC19): right column about 28%. */}
        <aside className="home-right" aria-label="Links and metrics" style={{ flex: '28 1 0', minWidth: 220 }}>
          <section className="card" aria-labelledby="ql-h">
            <h2 id="ql-h">Quick Links</h2>
            {/* AB#ST-006, criterion 2: each link opens in a new tab. */}
            {/* AB#PAM-14, U-05 G-HOME-39 (AC20): each link is followed by an external-link icon (box with arrow), one per line. */}
            <ul style={{ listStyle: 'none', padding: 0 }}>
              {QUICK_LINKS.map((l) => (
                <li key={l.label} style={{ marginBottom: 6 }}>
                  <ExternalLink href={l.href}>{l.label}</ExternalLink>{' '}
                  <svg aria-hidden="true" focusable="false" width="12" height="12" viewBox="0 0 12 12" style={{ color: '#264A64', verticalAlign: 'baseline' }}>
                    <path d="M5 2H2v8h8V7" fill="none" stroke="currentColor" strokeWidth="1.2" />
                    <path d="M7 1h4v4M11 1L5.5 6.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
                  </svg>
                </li>
              ))}
            </ul>
          </section>
          {/* AB#ST-014, AC1 (01-home-dashboard.md): the alert summary cards come directly after Quick Links. */}
          {/* AB#PAM-12, criterion 1 (AC1, 01-home-dashboard.md): each card has a left half (large icon, area name, count
              of grants with alerts) and a right half (the alert counts), split by a thin vertical line. */}
          {alertCards.map((c) => (
            <section className="card" key={c.title} aria-label={c.title} style={{ display: 'flex', alignItems: 'stretch' }}>
              <div style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '8px 12px' }}>
                <CardIcon name={c.icon} />
                {/* AB#PAM-14, U-06.4 (AC6, G-HOME-41): the area name is bold navy about 20px, centred. */}
                <h2 style={{ fontSize: 20, fontWeight: 700, color: '#264A64', margin: '8px 0 4px' }}>{c.title}</h2>
                {/* AB#ST-004, criterion 2 (BR-MET-05): the grants with an alert, and the share of them with an alert over 30 days. */}
                {/* AB#PAM-14, U-06.4 (AC6, AC7, G-HOME-41, G-HOME-42): the count is big and bold on its own line, then "Grants with Alerts";
                    no level line is shown on any card. */}
                <strong style={{ display: 'block', fontSize: 28, lineHeight: 1.2 }}>{c.total}</strong>
                <p style={{ margin: '0 0 2px' }}>Grants with Alerts</p>
                <p style={{ margin: 0 }}><strong>{c.over}%</strong> over 30 days</p>
              </div>
              <ul style={{ flex: '1 1 0', minWidth: 0, listStyle: 'none', margin: 0, padding: '8px 0 8px 16px', borderLeft: '1px solid #ccc' }}>
                {c.items.map((i) => {
                  const n = c.countOf(i);
                  // AB#ST-064, criterion 1 (UAT-03): the count against the same day's Appian Test count, with any difference explained.
                  const check = appianVariance(n, appianCounts?.[i]);
                  return (
                    <li key={i} style={{ marginBottom: 10 }}>
                      {/* AB#ST-004, criterion 3: a sub-count opens My Assigned Grants filtered to its alert. */}
                      {/* AB#PAM-14, U-06.4 (AC8, G-HOME-43): the count and label are dark text, not link colour; the click still filters. */}
                      <a href={alertHref(i)} style={{ color: '#222222' }}><strong>{n}</strong><br />{cardItemLabel(i)}</a>
                      {check.text !== '' && <><br /><span className="appian-check">{check.text}</span></>}
                      {/* AB#ST-005, criteria 1-3: trend figure when the earlier count is known. */}
                      {earlierCounts && earlierCounts[i] !== undefined && (
                        <MetricTrendLine today={n} earlier={earlierCounts[i]} days={tileTrendDays(i)} />
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {/* AB#ST-007, criterion 1 (FR-HOME-07): My PAM Activity, newest first; each line links to its record. It sits below the alert cards. */}
          <section className="card" aria-labelledby="act-h">
            <h2 id="act-h">My PAM Activity</h2>
            {myActivity.length === 0 ? (
              <p>No recent activity.</p>
            ) : (
              <ul>
                {myActivity.map((a, i) => (
                  <li key={`${a.href}-${i}`}>
                    <a href={a.href}>{a.action}: {a.detail}</a> <span>{formatDisplayDateTime(a.at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}

export const HOME_SCRIPT = `(function(){
// AB#PAM-14, G-HOME-13 (AC1): Refresh is a link to the same grid (filters, sort and Load More counts); no script resets it.
var t=document.getElementById('home-grants'),b=document.getElementById('home-note');
var d=document.getElementById('home-note-dialog'),c=document.getElementById('home-note-cancel');
if(d&&b){var modal=typeof d.showModal==='function';if(!modal)d.style.display='none';
b.addEventListener('click',function(){if(b.disabled)return;if(modal)d.showModal();else{d.style.display='block';d.setAttribute('open','');}});
if(c)c.addEventListener('click',function(){if(modal)d.close();else{d.style.display='none';d.removeAttribute('open');}});}
if(!t||!b)return;
// AB#PAM-14, U-04 G-PRQ-26 (AC4): the "N selected" count lives in the grid footer bar (layout.ts); this script only enables the note button.
t.addEventListener('change',function(){var n=t.querySelectorAll('tbody input[type=checkbox]:checked').length;b.disabled=n===0;});
// AB#PAM-14, U-06.4 (AC1, G-HOME-31): the header checkbox selects or clears every grid row. Each row gets a change event so the footer count (layout.ts) and the note button update.
var all=document.getElementById('home-select-all');
if(all)all.addEventListener('change',function(){t.querySelectorAll('tbody input[type=checkbox]').forEach(function(x){if(x.checked!==all.checked){x.checked=all.checked;x.dispatchEvent(new Event('change',{bubbles:true}));}});});
})();`;
