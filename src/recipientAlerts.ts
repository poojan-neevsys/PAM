// AB#ST-010, FR-RPT-09 (UEI view): the Recipient Alerts report, UEI view. The rows are the recipient groups of the Recipients
// grid (see recipientGrid.ts) whose UEI expiration falls in an alert window. Read-only.
import type { RecipientGridGrant } from './contactStore';
import { metricTrend } from './metricTrends';
import { recipientGridRows } from './recipientGrid';
import type { RecipientGridFilters, RecipientGridRow } from './recipientGrid';

// AB#ST-010, criterion 2 (Alert column) and criterion 3 (Alert filter): the UEI alert names.
// Assumption: a UEI is "Expired" when its expiration date is before today; the other windows are 0 to 30 days,
// 31 to 60 days and 61 to 120 days from expiration. A UEI more than 120 days from expiration has no alert.
export const UEI_ALERT_EXPIRED = 'UEI Expired';
export const UEI_ALERT_EXPIRING_30 = 'UEI Expiring in 30 Days';
export const UEI_ALERT_EXPIRING_60 = 'UEI Expiring in 60 Days';
export const UEI_ALERT_EXPIRING_120 = 'UEI Expiring in 120 Days';
export const UEI_ALERT_TYPES: readonly string[] = [
  UEI_ALERT_EXPIRED,
  UEI_ALERT_EXPIRING_30,
  UEI_ALERT_EXPIRING_60,
  UEI_ALERT_EXPIRING_120,
];

// AB#ST-030, AC1: the ALERT default of the New Recipient tab, and the alert name of its rows.
export const NEW_RECIPIENT_ALERT = 'New Recipient';

const DAY_MS = 24 * 60 * 60 * 1000;

// The alert of a UEI from its days from expiration (negative once passed); null when it is outside every window.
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

// AB#ST-010, criterion 2 (chart): the axis label of a trend point, e.g. "Oct 2026".
export function trendMonthLabel(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

// One row of the UEI grid.
export interface UeiAlertRow {
  recipient: string;
  // True when the recipient has a name (only then the name opens Recipient Detail).
  named: boolean;
  alert: string;
  activeGrants: number;
  uei: string;
  // yyyy-mm-dd, derived from today and the days from expiration.
  expirationDate: string;
  daysFromExpiration: number;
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
  // The UEI tab rows (UEI expiration-window alerts), filtered by the report filters.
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

// AB#ST-030, AC1 (New Recipient tab): a New Recipient alert is a dated recipient group with exactly one active grant.
// Assumption: the data holds no recipient start date, so a recipient new to PAM is taken as one with a single active grant.
// Its alert is not limited to the UEI windows (see newRecipientRows).
const isNewRecipient = (g: DatedGroup): boolean => g.activeGrants === 1;

function rowOf(g: DatedGroup, today: string, alert: string): UeiAlertRow {
  return {
    recipient: g.name,
    named: g.named,
    alert,
    activeGrants: g.activeGrants,
    uei: g.uei,
    expirationDate: addDays(today, g.daysFromExpiration),
    daysFromExpiration: g.daysFromExpiration,
  };
}

function toUeiRow(g: DatedGroup, today: string): UeiAlertRow | null {
  const alert = ueiAlertFor(g.daysFromExpiration);
  return alert === null ? null : rowOf(g, today, alert);
}

// AB#ST-010, criteria 1-3 (FR-RPT-09): the UEI view. The grid rows follow the report filters (Portfolio, Region, Grant Program,
// Program Office, State/Territory, Business Type, Alert); the tiles and the trend use every recipient, as the report's totals.
// Assumption: the trend counts each UEI in the alert window it falls in on that date, from its current expiration date
// (no alert history is kept). "UEIs Expired" compares today with the count expired trendDays ago.
export function ueiAlertView(
  grants: readonly RecipientGridGrant[],
  filters: RecipientGridFilters,
  today: string,
  trendDays: number
): UeiAlertView {
  const dated = recipientGridRows(grants, NO_FILTERS, 'all', '', today).filter(isDated);
  const alertRows = (groups: DatedGroup[]): UeiAlertRow[] =>
    groups.map((g) => toUeiRow(g, today)).filter((r): r is UeiAlertRow => r !== null);

  // The grid rows of both tabs follow every report filter except Alert; the Alert filter is applied per tab below.
  const gridFiltered = recipientGridRows(grants, { ...filters, alert: [] }, 'all', '', today).filter(isDated);
  const wanted = filters.alert.map((a) => a.trim().toLowerCase()).filter((a) => a !== '');
  const alertWanted = (alert: string) => wanted.length === 0 || wanted.includes(alert.trim().toLowerCase());

  const rows = alertRows(gridFiltered).filter((r) => alertWanted(r.alert));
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
  const alertTotal = alertRows(dated).length;
  const newRecipientTotal = dated.filter(isNewRecipient).length;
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
  const trend: UeiTrendSeries[] = UEI_ALERT_TYPES.map((alert) => ({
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
