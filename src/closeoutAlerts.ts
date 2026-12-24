// AB#ST-004, FR-RPT-03 (BR-ALR-21 to 23): the Closeout Alerts report. The rows are the grants with a closeout alert.
import type { GrantRow } from './contactStore';
import { daysUntil } from './carryoverAlerts';
import { TREND_DAYS_DEFAULT } from './metricTrends';

const DAY_MS = 24 * 60 * 60 * 1000;

// AB#ST-004, criterion 2 (BR-ALR-21 to 23): the stored alert names of the report. Assumption: the repository names only
// "Closeout Ready" (the Home card); the other two names, and the order of the three rules, are assumed.
export const CLOSEOUT_READY_ALERT = 'Closeout Ready'; // BR-ALR-21
export const CLOSEOUT_PERIOD_ALERT = 'Closeout Period'; // BR-ALR-22
// AB#PAM-14, U-11.1 (AC5): the stored name per docs/reference/lov/alert-types.csv (code 27).
export const PAST_DUE_CLOSEOUT_ALERT = 'Closeout Past Due'; // BR-ALR-23

// AB#ST-004, criterion 1: the three tiles, in order, each counting the grants with its alert.
export const CLOSEOUT_TILES: { label: string; alert: string }[] = [
  { label: 'Grants with Ready Closeouts', alert: CLOSEOUT_READY_ALERT },
  { label: 'Closeout Periods', alert: CLOSEOUT_PERIOD_ALERT },
  { label: 'Past Due Closeouts', alert: PAST_DUE_CLOSEOUT_ALERT },
];

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();
const isCloseoutAlert = (alert: string): boolean => CLOSEOUT_TILES.some((t) => same(t.alert, alert));

// One row of the grid, as read from the grant and its active alerts.
export interface CloseoutAlertRow {
  grantId: number;
  fain: string;
  recipient: string;
  budgetPeriodStart: string;
  budgetPeriodEnd: string;
  projectPeriodStart: string;
  projectPeriodEnd: string;
  daysUntilEnd: number | null;
  status: string;
  // AB#PAM-14, U-11.1 (AC4, AC6): the grant's Portfolio, Region, Grant Program, Program Office and GMM/MGM (the filter boxes).
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  gsModule: string;
  people: GrantRow['people'];
  // The closeout alerts of the grant (the Alerts column).
  alerts: string[];
}

// AB#ST-004, criterion 2: the rows are the grants with at least one closeout alert, in the order of the grants given.
// AB#PAM-14, U-11.1: portfolios are the grant's Portfolio by grant id (grantPortfolios), blank when not given.
export function closeoutAlertRows(
  grants: readonly GrantRow[],
  alertsByGrant: ReadonlyMap<number, string[]>,
  today: string,
  portfolios: Readonly<Record<number, string>> = {}
): CloseoutAlertRow[] {
  const rows: CloseoutAlertRow[] = [];
  for (const g of grants) {
    const alerts = (alertsByGrant.get(g.id) ?? []).filter(isCloseoutAlert);
    if (alerts.length === 0) continue;
    rows.push({
      grantId: g.id,
      fain: g.fain,
      recipient: g.recipient,
      budgetPeriodStart: g.currentBudgetStart ?? '',
      budgetPeriodEnd: g.currentBudgetEnd ?? '',
      projectPeriodStart: g.projectPeriodStart ?? '',
      projectPeriodEnd: g.projectPeriodEnd ?? '',
      daysUntilEnd: daysUntil(g.projectPeriodEnd, today),
      status: g.status ?? '',
      portfolio: portfolios[g.id] ?? '',
      region: g.region ?? '',
      grantProgram: g.grantProgram ?? '',
      programOffice: g.programOffice ?? '',
      gsModule: g.gsModule ?? '',
      people: g.people,
      alerts,
    });
  }
  return rows;
}

// AB#PAM-14, U-11.1 (AC3-AC5), spec 16-reports-closeout.md: the filter boxes of the Closeout grid, in the order of the spec (row 1:
// Portfolio to Recipient; row 2: GMM/MGM to Alert). The key is the row field or role the box filters; the label is the box's text.
export const CLOSEOUT_FILTER_FIELDS: { key: string; label: string }[] = [
  { key: 'portfolio', label: 'Portfolio' },
  { key: 'region', label: 'Region' },
  { key: 'grantProgram', label: 'Grant Program' },
  { key: 'programOffice', label: 'Program Office' },
  { key: 'recipient', label: 'Recipient' },
  { key: 'gsModule', label: 'GMM/MGM' },
  { key: 'gms', label: 'GMS' },
  { key: 'gmo', label: 'GMO' },
  { key: 'po', label: 'PO' },
  { key: 'pao', label: 'PAO' },
  { key: 'alert', label: 'Alert' },
];

// The selected values of each filter box (several values combine with OR; the boxes combine with AND).
export type CloseoutFilters = Record<string, string[]>;

// AB#PAM-14, U-11.1 (AC3, AC5): the selected values of a Closeout request (repeated parameters named by the box key, trimmed, blanks
// dropped). The ALERT box is pre-set to the three closeout alerts when the request names none.
export function closeoutFiltersFrom(p: URLSearchParams): CloseoutFilters {
  const out: CloseoutFilters = {};
  for (const f of CLOSEOUT_FILTER_FIELDS) {
    out[f.key] = p.getAll(f.key).map((v) => v.slice(0, 100).trim()).filter((v) => v !== '');
  }
  if (out.alert.length === 0) out.alert = CLOSEOUT_TILES.map((t) => t.alert);
  return out;
}

// AB#PAM-14, U-11.1 (AC3, AC4): the rows that match every filter box that has values; a box matches when one of the row's values for it
// equals a selected value (case-insensitive).
export function filterCloseoutRows(rows: readonly CloseoutAlertRow[], filters: CloseoutFilters): CloseoutAlertRow[] {
  const norm = (v: string): string => v.trim().toLowerCase();
  const valuesOf = (r: CloseoutAlertRow, key: string): string[] => {
    switch (key) {
      case 'portfolio': return [r.portfolio];
      case 'region': return [r.region];
      case 'grantProgram': return [r.grantProgram];
      case 'programOffice': return [r.programOffice];
      case 'recipient': return [r.recipient];
      case 'gsModule': return [r.gsModule];
      case 'gms': return r.people.GMS;
      case 'gmo': return r.people.GMO;
      case 'po': return r.people.PO;
      case 'pao': return r.people.PAO;
      case 'alert': return r.alerts;
      default: return [];
    }
  };
  const boxes = Object.entries(filters)
    .map(([key, values]) => [key, values.map(norm).filter((v) => v !== '')] as const)
    .filter(([, values]) => values.length > 0);
  return rows.filter((r) =>
    boxes.every(([key, values]) => valuesOf(r, key).some((v) => values.includes(norm(v))))
  );
}

// AB#ST-020, criterion 1-2 (BR-ALR-20, closeout): the facts of one grant that decide closeout eligibility.
export interface CloseoutGrantFacts {
  // The grant status as stored (CLOSED, or the PMS code C, is a closed grant).
  status: string | null | undefined;
  // The grant end date (Project Period End Date), yyyy-mm-dd.
  projectPeriodEnd: string | null | undefined;
  // The document_status of each document number on the grant (CLOSED is a closed document number).
  documentStatuses: readonly (string | null | undefined)[];
  // true when every SF-425 report of the grant is complete.
  allSf425ReportsComplete: boolean;
}

export interface CloseoutEligibility {
  eligible: boolean;
  // Days since the grant end date (today minus the end date); null when the end date is not a real day.
  daysSinceEnd: number | null;
}

// AB#ST-020, criterion 1-2 (BR-ALR-20, closeout): the grant is eligible for the closeout alerts when it is not CLOSED, no
// document number is CLOSED and all SF-425 reports are complete. Days since end = today - grant end date.
// Assumption: the end date is not an eligibility condition (days since end is null when it is missing).
export function closeoutEligibility(facts: CloseoutGrantFacts, today: string): CloseoutEligibility {
  const isClosed = (status: string | null | undefined): boolean => ['CLOSED', 'C'].includes(String(status ?? '').trim().toUpperCase());
  const grantClosed = isClosed(facts.status);
  const documentClosed = facts.documentStatuses.some((s) => String(s ?? '').trim().toUpperCase() === 'CLOSED');
  const eligible = !grantClosed && !documentClosed && facts.allSf425ReportsComplete;
  const until = daysUntil(facts.projectPeriodEnd ?? undefined, today);
  // 0 - x (not -x) so that a day count of zero is +0, not -0.
  return { eligible, daysSinceEnd: until === null ? null : 0 - until };
}

// AB#ST-004, criterion 1 (FR-GEN-05): the tile count and the count that had the alert 30 days before (for the trend line).
// AB#R-49, criterion 2 (AC2): earlier is null when the count of 30 days ago is not known (no saved count for that day).
export interface CloseoutTile {
  label: string;
  today: number;
  earlier: number | null;
}

// Assumption (as in carryoverAlerts): only the active alerts and their start days are stored, so a grant counts as it was
// 30 days ago when its alert had become active on or before that day.
export function closeoutTiles(
  rows: readonly CloseoutAlertRow[],
  alertRows: readonly { grantId: number; alert: string; since: string }[],
  today: string
): CloseoutTile[] {
  const nowMs = Date.parse(`${today.slice(0, 10)}T00:00:00Z`);
  const cutoff = Number.isNaN(nowMs) ? '' : new Date(nowMs - TREND_DAYS_DEFAULT * DAY_MS).toISOString().slice(0, 10);
  return CLOSEOUT_TILES.map((t) => {
    const now = new Set(rows.filter((r) => r.alerts.some((a) => same(a, t.alert))).map((r) => r.grantId));
    const counted = alertRows.filter((r) => now.has(r.grantId) && same(r.alert, t.alert));
    // AB#R-49, criterion 2 (AC2): without a start day for a counted alert, or a valid date, the count of 30 days ago is unknown.
    const unknown = cutoff === '' || counted.some((r) => r.since.slice(0, 10) === '');
    const earlier = new Set(counted.filter((r) => r.since.slice(0, 10) <= cutoff).map((r) => r.grantId));
    return { label: t.label, today: now.size, earlier: unknown ? null : earlier.size };
  });
}
