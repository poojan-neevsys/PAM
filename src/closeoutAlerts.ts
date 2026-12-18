// AB#ST-004, FR-RPT-03 (BR-ALR-21 to 23): the Closeout Alerts report. The rows are the grants with a closeout alert.
import type { GrantRow } from './contactStore';
import { daysUntil } from './carryoverAlerts';
import { TREND_DAYS_DEFAULT } from './metricTrends';

const DAY_MS = 24 * 60 * 60 * 1000;

// AB#ST-004, criterion 2 (BR-ALR-21 to 23): the stored alert names of the report. Assumption: the repository names only
// "Closeout Ready" (the Home card); the other two names, and the order of the three rules, are assumed.
export const CLOSEOUT_READY_ALERT = 'Closeout Ready'; // BR-ALR-21
export const CLOSEOUT_PERIOD_ALERT = 'Closeout Period'; // BR-ALR-22
export const PAST_DUE_CLOSEOUT_ALERT = 'Past Due Closeout'; // BR-ALR-23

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
  // The filter values of the grant (AB#P-10, criterion 3): portfolio, region, grant program, program office and GMM/MGM.
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  gsModule: string;
  budgetPeriodStart: string;
  budgetPeriodEnd: string;
  projectPeriodStart: string;
  projectPeriodEnd: string;
  daysUntilEnd: number | null;
  status: string;
  people: GrantRow['people'];
  // The closeout alerts of the grant (the Alerts column).
  alerts: string[];
}

// AB#ST-004, criterion 2: the rows are the grants with at least one closeout alert, in the order of the grants given.
export function closeoutAlertRows(
  grants: readonly GrantRow[],
  alertsByGrant: ReadonlyMap<number, string[]>,
  today: string,
  portfolioOf: Readonly<Record<number, string>> = {}
): CloseoutAlertRow[] {
  const rows: CloseoutAlertRow[] = [];
  for (const g of grants) {
    const alerts = (alertsByGrant.get(g.id) ?? []).filter(isCloseoutAlert);
    if (alerts.length === 0) continue;
    rows.push({
      grantId: g.id,
      fain: g.fain,
      recipient: g.recipient,
      portfolio: portfolioOf[g.id] ?? '',
      region: g.region ?? '',
      grantProgram: g.grantProgram ?? '',
      programOffice: g.programOffice ?? '',
      gsModule: g.gsModule ?? '',
      budgetPeriodStart: g.currentBudgetStart ?? '',
      budgetPeriodEnd: g.currentBudgetEnd ?? '',
      projectPeriodStart: g.projectPeriodStart ?? '',
      projectPeriodEnd: g.projectPeriodEnd ?? '',
      daysUntilEnd: daysUntil(g.projectPeriodEnd, today),
      status: g.status ?? '',
      people: g.people,
      alerts,
    });
  }
  return rows;
}

// AB#P-10, criteria 2-3 (FR-GRID-01, FR-FLT-01, screen 16): the Closeout filters. Each single box holds one value ('' is Any); the
// ALERT box holds the closeout alerts the rows must carry (it opens on all three).
export interface CloseoutFilters {
  q: string;
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  recipient: string;
  gsModule: string;
  gms: string;
  gmo: string;
  po: string;
  pao: string;
  alert: string[];
}

// The filter values from the query string. The ALERT box starts on all three closeout alerts when the query has no alert value.
export function closeoutFiltersFrom(params: URLSearchParams): CloseoutFilters {
  const one = (name: string) => (params.get(name) ?? '').trim().slice(0, 200);
  return {
    q: (params.get('q') ?? '').trim().slice(0, 100),
    portfolio: one('portfolio'),
    region: one('region'),
    grantProgram: one('grantProgram'),
    programOffice: one('programOffice'),
    recipient: one('recipient'),
    gsModule: one('gsModule'),
    gms: one('gms'),
    gmo: one('gmo'),
    po: one('po'),
    pao: one('pao'),
    alert: params.has('alert')
      ? params.getAll('alert').map((v) => v.trim().slice(0, 200)).filter((v) => v !== '').slice(0, 20)
      : CLOSEOUT_TILES.map((t) => t.alert),
  };
}

// AB#P-10, criterion 2 (FR-GRID-01): the keyword matches the FAIN, Alerts, Recipient, Grant Program, GMM/MGM and the GMS, GMO, PO and PAO names.
export function closeoutKeywordMatch(r: CloseoutAlertRow, keyword: string): boolean {
  const kw = keyword.trim().toLowerCase();
  if (kw === '') return true;
  const values = [r.fain, r.alerts.join(', '), r.recipient, r.grantProgram, r.gsModule, ...r.people.GMS, ...r.people.GMO, ...r.people.PO, ...r.people.PAO];
  return values.some((v) => (v ?? '').toLowerCase().includes(kw));
}

// AB#P-10, criterion 3: the rows that match every filter (filters combine with AND; '' matches every row; the ALERT box matches a row
// that carries one of the selected alerts).
export function filterCloseoutRows(rows: readonly CloseoutAlertRow[], f: CloseoutFilters): CloseoutAlertRow[] {
  const pick = (value: string, actual: string) => value === '' || same(actual, value);
  const pickAny = (value: string, actual: readonly string[]) => value === '' || actual.some((a) => same(a, value));
  const alerts = f.alert.map((a) => a.trim().toLowerCase());
  return rows.filter(
    (r) =>
      closeoutKeywordMatch(r, f.q) &&
      pick(f.portfolio, r.portfolio) &&
      pick(f.region, r.region) &&
      pick(f.grantProgram, r.grantProgram) &&
      pick(f.programOffice, r.programOffice) &&
      pick(f.recipient, r.recipient) &&
      pick(f.gsModule, r.gsModule) &&
      pickAny(f.gms, r.people.GMS) &&
      pickAny(f.gmo, r.people.GMO) &&
      pickAny(f.po, r.people.PO) &&
      pickAny(f.pao, r.people.PAO) &&
      r.alerts.some((a) => alerts.includes(a.trim().toLowerCase()))
  );
}

// AB#P-10, criterion 3: the choices of each Closeout filter box. Portfolio, Region, Grant Program, Program Office and GMM/MGM take the
// N-02 fixed list when one is given; the others take the distinct values of the rows (sorted). The ALERT box offers the closeout alerts.
export function closeoutFilterOptions(
  rows: readonly CloseoutAlertRow[],
  fixed: { portfolio?: readonly string[]; region?: readonly string[]; grantProgram?: readonly string[]; programOffice?: readonly string[]; gsModule?: readonly string[] } = {}
): Record<string, string[]> {
  const values = (pick: (r: CloseoutAlertRow) => readonly string[]) => {
    const set = new Set<string>();
    for (const r of rows) for (const v of pick(r)) if (v.trim() !== '') set.add(v.trim());
    return [...set].sort((a, b) => a.localeCompare(b));
  };
  return {
    portfolio: fixed.portfolio ? [...fixed.portfolio] : values((r) => [r.portfolio]),
    region: fixed.region ? [...fixed.region] : values((r) => [r.region]),
    grantProgram: fixed.grantProgram ? [...fixed.grantProgram] : values((r) => [r.grantProgram]),
    programOffice: fixed.programOffice ? [...fixed.programOffice] : values((r) => [r.programOffice]),
    recipient: values((r) => [r.recipient]),
    gsModule: fixed.gsModule ? [...fixed.gsModule] : values((r) => [r.gsModule]),
    gms: values((r) => r.people.GMS),
    gmo: values((r) => r.people.GMO),
    po: values((r) => r.people.PO),
    pao: values((r) => r.people.PAO),
    alert: CLOSEOUT_TILES.map((t) => t.alert),
  };
}

// AB#P-10, criterion 1 (FR-EXP-01): the Excel grid of the Closeout rows, in the order of the screen. Row 0 is the header.
export const CLOSEOUT_EXPORT_HEADERS: readonly string[] = [
  'FAIN', 'Alerts', 'Recipient', 'Budget Period', 'Project Period', 'Days Until Project Period End Date', 'Status', 'GMS', 'GMO', 'PO', 'PAO',
];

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
export interface CloseoutTile {
  label: string;
  today: number;
  earlier: number;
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
    const earlier = new Set(
      alertRows
        .filter((r) => now.has(r.grantId) && same(r.alert, t.alert) && r.since.slice(0, 10) !== '' && cutoff !== '' && r.since.slice(0, 10) <= cutoff)
        .map((r) => r.grantId)
    );
    return { label: t.label, today: now.size, earlier: earlier.size };
  });
}
