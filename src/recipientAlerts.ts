// AB#ST-010, FR-RPT-09 (UEI view): the Recipient Alerts report, UEI view. The rows are the recipient groups of the Recipients
// grid (see recipientGrid.ts) whose UEI has an alert. Read-only.
import type * as NightlyAlertRefresh from './nightlyAlertRefresh';
import type { RecipientGridGrant } from './contactStore';
import { metricTrend } from './metricTrends';
import { recipientGridRows } from './recipientGrid';
import type { RecipientGridFilters, RecipientGridRow } from './recipientGrid';

// Loading rule: the unit tests load this file from source with a mocked require that knows only the two modules above, so the
// shared UEI rule (nightlyAlertRefresh.ts) is required on first use, inside ueiAlertView, and not at load time.
function nightlyAlertRefreshModule(): typeof NightlyAlertRefresh {
  return require('./nightlyAlertRefresh');
}

// AB#ST-010, criterion 2 (Alert column) and criterion 3 (Alert filter): the UEI alert names.
// AB#PAM-14, G-RPT-53 (BR-ALR-01/02): the tag names are UEI Expired, UEI Exp 30 Days, UEI Exp 60 Days, UEI Exp 120 Days and
// UEI Registration Missing.
export const UEI_ALERT_EXPIRED = 'UEI Expired';
export const UEI_ALERT_EXPIRING_30 = 'UEI Exp 30 Days';
export const UEI_ALERT_EXPIRING_60 = 'UEI Exp 60 Days';
export const UEI_ALERT_EXPIRING_120 = 'UEI Exp 120 Days';
export const UEI_ALERT_REGISTRATION_MISSING = 'UEI Registration Missing';
// The name the shared UEI rule (nightlyAlertRefresh/uei.ts) gives the 30 day alert; the report shows it as UEI_ALERT_EXPIRING_30.
const SHARED_RULE_EXPIRING_30 = 'UEI Expiring in 30 Days';
// The windows of the trend chart (the report's own 60 and 120 day windows are kept for the trend and the tiles).
export const UEI_TREND_ALERT_TYPES: readonly string[] = [
  UEI_ALERT_EXPIRED,
  UEI_ALERT_EXPIRING_30,
  UEI_ALERT_EXPIRING_60,
  UEI_ALERT_EXPIRING_120,
];
// The Alert filter of the UEI view offers every UEI alert the report shows.
export const UEI_ALERT_TYPES: readonly string[] = [...UEI_TREND_ALERT_TYPES, UEI_ALERT_REGISTRATION_MISSING];

// AB#ST-030, AC1: the ALERT default of the New Recipient tab, and the alert name of its rows.
export const NEW_RECIPIENT_ALERT = 'New Recipient';

const DAY_MS = 24 * 60 * 60 * 1000;

// The Expired and Expiring in 30 Days boundaries are the shared UEI rule (ueiAlertForExpiry in nightlyAlertRefresh.ts), the same
// function the nightly refresh uses (AB#P-06, criterion 5). The 31 to 60 and 61 to 120 day windows stay the report's own windows.
// The report's own day windows for a UEI, from its days from expiration (negative once passed). Same boundaries as the shared
// rule for Expired (before 0 days) and Expiring in 30 Days (0 to 30 days). Null when outside every window.
export function ueiAlertFor(days: number): string | null {
  if (days < 0) return UEI_ALERT_EXPIRED;
  if (days <= 30) return UEI_ALERT_EXPIRING_30;
  if (days <= 60) return UEI_ALERT_EXPIRING_60;
  if (days <= 120) return UEI_ALERT_EXPIRING_120;
  return null;
}

// Whole days from one yyyy-mm-dd day to another (to minus from).
function dayOffset(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

function addDays(day: string, offset: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + offset * DAY_MS).toISOString().slice(0, 10);
}

// The same day of the month, the given number of months earlier (clamped to the last day of a shorter month).
function addMonths(day: string, months: number): string {
  const [y, m, d] = day.split('-').map((p) => Number(p));
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, lastDay))).toISOString().slice(0, 10);
}

// AB#ST-010, criterion 2 (chart) / AB#PAM-14, G-RPT-56 (AC3): the axis label of a trend point, e.g. "Oct '26" (month, then a
// two-digit year after an apostrophe).
export function trendMonthLabel(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  const month = d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  const yy = String(d.getUTCFullYear() % 100).padStart(2, '0');
  return `${month} '${yy}`;
}

// One row of the UEI grid.
export interface UeiAlertRow {
  recipient: string;
  // True when the recipient has a name (only then the name opens Recipient Detail).
  named: boolean;
  alert: string;
  activeGrants: number;
  uei: string;
  // yyyy-mm-dd, derived from today and the days from expiration; empty when the UEI has no registration record.
  expirationDate: string;
  // Null when the UEI has no registration record (UEI Registration Missing).
  daysFromExpiration: number | null;
}

export interface UeiAlertTile {
  label: string;
  count: number;
  // Trend text, e.g. "↑ 3 (+10%) vs. 80 days ago"; empty when the tile has no trend.
  trend: string;
}

export interface UeiTrendSeries {
  alert: string;
  // One count per trend date, in the same order.
  values: number[];
}

export interface UeiAlertView {
  // The UEI tab rows (UEI alerts), filtered by the report filters.
  rows: UeiAlertRow[];
  // AB#ST-030, AC1 (New Recipient tab): its own rows, alert "New Recipient", filtered by the report filters.
  newRecipientRows: UeiAlertRow[];
  tiles: UeiAlertTile[];
  // AB#ST-010, FR-RPT-09 (New Recipient view): the tiles of the second view of the page.
  newRecipientTiles: UeiAlertTile[];
  // The three points of the trend chart (yyyy-mm-dd): two and one months ago, and today.
  trendDates: string[];
  trend: UeiTrendSeries[];
}

// AB#ST-010, FR-RPT-09: the two views of the Recipient Alerts page. UEI is the default; any other value shows UEI.
export type RecipientAlertsView = 'uei' | 'new';
export function parseRecipientAlertsView(raw: string | null | undefined): RecipientAlertsView {
  return raw === 'new' ? 'new' : 'uei';
}

type DatedGroup = RecipientGridRow & { daysFromExpiration: number };

const NO_FILTERS: RecipientGridFilters = {
  portfolio: [],
  region: [],
  grantProgram: [],
  programOffice: [],
  recipientState: [],
  businessType: [],
  alert: [],
};

// A recipient group with a UEI and a recorded expiration date.
const isDated = (g: RecipientGridRow): g is DatedGroup => g.uei !== '' && g.daysFromExpiration !== null;

// AB#R-42, BR-ALR-60 (AC1-AC4): the New Recipient rule is the shared one (nightlyAlertRefresh/newRecipients.ts), stored by the nightly
// refresh as the "New Recipient" alert on every grant of a qualifying recipient (closed grants included). A recipient group is new when
// it has at least one active grant and every active grant carries that alert. The grid, the report, Recipient Detail and Grant Detail
// all read the same stored alert, so they agree. Not limited to the UEI windows (see newRecipientRows).
const isClosedStatus = (status: string): boolean => ['c', 'closed'].includes(status.trim().toLowerCase());

// The keys (recipient name and UEI, as the Recipients grid groups them) of the recipients that are New Recipient, from every grant.
function newRecipientKeys(grants: readonly RecipientGridGrant[]): Set<string> {
  const groups = new Map<string, { active: number; allNew: boolean }>();
  for (const g of grants) {
    const name = g.recipient.trim();
    if (name === '') continue;
    const key = JSON.stringify([name, g.uei.trim()]);
    const agg = groups.get(key) ?? { active: 0, allNew: true };
    if (!isClosedStatus(g.status)) {
      agg.active += 1;
      if (!g.alerts.includes(NEW_RECIPIENT_ALERT)) agg.allNew = false;
    }
    groups.set(key, agg);
  }
  return new Set([...groups].filter(([, agg]) => agg.active > 0 && agg.allNew).map(([key]) => key));
}

// AB#R-46, criterion 2 (AC3): the UEI view counts only recipients with at least one Open, Pending or Reopened grant (stored values
// as the grid reads them); a recipient with only closed grants, or only grants with no PMS status, is left out of the UEI tab.
const isOpenStatus = (status: string): boolean => ['o', 'open', 'p', 'pending', 'r', 'reopened'].includes(status.trim().toLowerCase());

// The keys (recipient name and UEI) of the recipients that have at least one open grant.
function openRecipientKeys(grants: readonly RecipientGridGrant[]): Set<string> {
  const keys = new Set<string>();
  for (const g of grants) {
    if (isOpenStatus(g.status)) keys.add(JSON.stringify([g.recipient.trim(), g.uei.trim()]));
  }
  return keys;
}

// AB#PAM-14, G-RPT-54 (AC5): the expiration date as shown on the screen, e.g. "2/25/2027 7:00 PM EST".
function expirationLabel(day: string): string {
  const [y, m, d] = day.split('-').map((p) => Number(p));
  return `${m}/${d}/${y} 7:00 PM EST`;
}

function rowOf(g: RecipientGridRow, today: string, alert: string): UeiAlertRow {
  return {
    recipient: g.name,
    named: g.named,
    alert,
    activeGrants: g.activeGrants,
    uei: g.uei,
    expirationDate: g.daysFromExpiration === null ? '' : expirationLabel(addDays(today, g.daysFromExpiration)),
    daysFromExpiration: g.daysFromExpiration,
  };
}

// AB#P-06, criteria 4-5: the UEI alert of a recipient group with a UEI. The shared rule (ueiAlertForExpiry, the one the nightly
// refresh uses) is the only rule for the alert rows: Expired, Expiring in 30 Days and UEI Registration Missing (no expiration
// date). A UEI more than 30 days away has no alert row, as in the refresh, so the report and the refresh show the same UEIs.
function ueiGroupAlert(g: RecipientGridRow, today: string): string | null {
  const expiry = g.daysFromExpiration === null ? undefined : addDays(today, g.daysFromExpiration);
  const alert = nightlyAlertRefreshModule().ueiAlertForExpiry(expiry, today);
  // AB#PAM-14, G-RPT-53: the report's name for the 30 day alert.
  return alert === SHARED_RULE_EXPIRING_30 ? UEI_ALERT_EXPIRING_30 : alert;
}

// The UEI rows of the recipient groups that carry a UEI and have an alert.
function ueiRowsOf(groups: readonly RecipientGridRow[], today: string): UeiAlertRow[] {
  const out: UeiAlertRow[] = [];
  for (const g of groups) {
    if (g.uei === '') continue;
    const alert = ueiGroupAlert(g, today);
    if (alert !== null) out.push(rowOf(g, today, alert));
  }
  return out;
}

// AB#ST-010, criteria 1-3 (FR-RPT-09): the UEI view. The grid rows follow the report filters (Portfolio, Region, Grant Program,
// Program Office, State/Territory, Business Type, Alert); the tiles and the trend use every recipient, as the report's totals.
// AB#P-06, criterion 5: the UEI rows use the same UEI rule as the nightly refresh (ueiGroupAlert), so the report shows the same
// UEIs, including the UEIs with no registration record.
// Assumption: the trend counts each UEI in the alert window it falls in on that date, from its current expiration date
// (no alert history is kept). "UEIs Expired" compares today with the count expired trendDays ago.
export function ueiAlertView(
  grants: readonly RecipientGridGrant[],
  filters: RecipientGridFilters,
  today: string,
  trendDays: number
): UeiAlertView {
  const all = recipientGridRows(grants, NO_FILTERS, 'all', '', today);
  // AB#R-46, criterion 2 (AC3): the UEI tiles, list and export use only the recipients with an open grant.
  const openKeys = openRecipientKeys(grants);
  const isOpenRecipient = (g: RecipientGridRow): boolean => openKeys.has(JSON.stringify([g.name.trim(), g.uei.trim()]));
  const open = all.filter(isOpenRecipient);
  const dated = open.filter(isDated);

  // The grid rows of both tabs follow every report filter except Alert; the Alert filter is applied per tab below.
  const gridFiltered = recipientGridRows(grants, { ...filters, alert: [] }, 'all', '', today);
  const wanted = filters.alert.map((a) => a.trim().toLowerCase()).filter((a) => a !== '');
  const alertWanted = (alert: string) => wanted.length === 0 || wanted.includes(alert.trim().toLowerCase());
  // AB#R-42, BR-ALR-60: the New Recipient keys are read from every grant, so a report filter cannot hide one of a recipient's grants.
  const newKeys = newRecipientKeys(grants);
  const isNewRecipient = (g: RecipientGridRow): boolean => g.activeGrants > 0 && newKeys.has(JSON.stringify([g.name, g.uei]));

  const rows = ueiRowsOf(gridFiltered.filter(isOpenRecipient), today).filter((r) => alertWanted(r.alert));
  const newRecipientRows = gridFiltered
    .filter(isNewRecipient)
    .map((g) => rowOf(g, today, NEW_RECIPIENT_ALERT))
    .filter((r) => alertWanted(r.alert));

  // Windows of the tiles, the same as the alert windows (0 to 30, 31 to 60, 61 to 120 days).
  const between = (lo: number, hi: number) => dated.filter((g) => g.daysFromExpiration >= lo && g.daysFromExpiration <= hi).length;
  const expiredNow = dated.filter((g) => g.daysFromExpiration < 0).length;
  // Expired trendDays ago: the expiration was before that day, i.e. its days from expiration plus trendDays is negative.
  const expiredThen = dated.filter((g) => g.daysFromExpiration + trendDays < 0).length;

  const activeUeis = dated.filter((g) => g.daysFromExpiration >= 0).length;
  const alertTotal = ueiRowsOf(open, today).length;
  const newRecipientTotal = all.filter(isNewRecipient).length;
  const tiles: UeiAlertTile[] = [
    { label: 'Total UEI Alerts', count: alertTotal, trend: '' },
    { label: 'Active UEIs', count: activeUeis, trend: '' },
    { label: 'UEIs Expiring in 30 Days', count: between(0, 30), trend: '' },
    { label: 'UEIs Expiring in 60 Days', count: between(31, 60), trend: '' },
    { label: 'UEIs Expiring in 120 Days', count: between(61, 120), trend: '' },
    { label: 'UEIs Expired', count: expiredNow, trend: metricTrend(expiredNow, expiredThen, trendDays).text },
  ];

  // AB#ST-010, criterion 2: the trend over three months, one line per alert.
  const trendDates = [addMonths(today, -2), addMonths(today, -1), today];
  const trend: UeiTrendSeries[] = UEI_TREND_ALERT_TYPES.map((alert) => ({
    alert,
    values: trendDates.map((day) => {
      // The days from expiration on that day are the current days plus the days between that day and today.
      const shift = dayOffset(day, today);
      return dated.filter((g) => ueiAlertFor(g.daysFromExpiration + shift) === alert).length;
    }),
  }));

  // AB#ST-030, AC1 (New Recipient tab): the tiles are Active UEIs and Total New Recipient Alerts, the total counted over
  // the New Recipient rows of the view (every recipient, as the other totals).
  const newRecipientTiles: UeiAlertTile[] = [
    { label: 'Active UEIs', count: activeUeis, trend: '' },
    { label: 'Total New Recipient Alerts', count: newRecipientTotal, trend: '' },
  ];

  return { rows, newRecipientRows, tiles, newRecipientTiles, trendDates, trend };
}
