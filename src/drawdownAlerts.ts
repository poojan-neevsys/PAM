// AB#ST-005, FR-RPT-04: the Drawdown Alerts report. One row per document number that carries a drawdown alert. The rules of the
// document numbers (Active / All) are those of the Financial Summary (financialSummary.ts).
import type { GrantRow } from './contactStore';
import { filterFinancialLines } from './financialSummary';
import type { PmsFinancialLine } from './financialSummary';
import { reportFilterMatches } from './reportGrid';

// AB#ST-005, criteria 1-3: the drawdown alert names. Assumption: the stored alert names are these texts (the same "No Drawdown"
// names as the Drawdowns card on Home and the grant tiles; the full drawdown name is assumed, the repository has no list of it).
export const NO_DRAWDOWN_ALERTS: readonly string[] = ['No Drawdown 90 Days', 'No Drawdown 120 Days', 'No Drawdown 180+ Days'];
export const FULL_DRAWDOWN_ALERT = 'Full Drawdown 120 Days';
export const DRAWDOWN_ALERTS: readonly string[] = [...NO_DRAWDOWN_ALERTS, FULL_DRAWDOWN_ALERT];

const norm = (v: string): string => v.trim().toLowerCase();
const hasAlert = (alerts: readonly string[], names: readonly string[]): boolean =>
  alerts.some((a) => names.some((n) => norm(n) === norm(a)));

// AB#ST-005, criterion 1: Active is the default tab (document numbers not CLOSED); All is every document number.
export type DrawdownTab = 'active' | 'all';
export function parseDrawdownTab(raw: string | null | undefined): DrawdownTab {
  return raw === 'all' ? 'all' : 'active';
}

// AB#ST-005, criterion 2 / AB#PAM-10, FR-FLT-01 (AC1, AC3): the filters of the report, in the order of the screen: Portfolio, Region,
// Grant Program, Program Office, Recipient, GMM/MGM, GMS, GMO, PO, PAO, Alert. Values inside one filter combine with OR; the filters
// with AND. The people filters hold names; the Alert filter holds alert names (a row matches when one of its alerts is selected).
export interface DrawdownAlertFilters {
  portfolio?: string[];
  region?: string[];
  grantProgram?: string[];
  programOffice?: string[];
  recipient?: string[];
  gsModule?: string[];
  gms?: string[];
  gmo?: string[];
  po: string[];
  pao: string[];
  alert?: string[];
}

// One row of the grid: a document number, with the grant it is shown with (first grant of the document number).
export interface DrawdownAlertRow {
  grantId: number;
  documentNumber: string;
  alerts: string[];
  fain: string;
  recipient: string;
  obligationStart: string;
  obligationEnd: string;
  people: GrantRow['people'];
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  gsModule: string;
}

// AB#ST-005, criterion 2: one row per document number that has a drawdown alert. The grants are those of the tab
// (the caller passes them); the document numbers of the tab are the active ones on Active and every one on All.
// AB#PAM-10, FR-FLT-01: portfolios are the grant's Portfolio by grant id (grantPortfolios), blank when not given.
export function drawdownAlertRows(
  grants: readonly GrantRow[],
  linesOf: (grantId: number) => readonly PmsFinancialLine[],
  tab: DrawdownTab,
  portfolios: Readonly<Record<number, string>> = {}
): DrawdownAlertRow[] {
  const seen = new Set<string>();
  const rows: DrawdownAlertRow[] = [];
  for (const g of grants) {
    const lines = filterFinancialLines(linesOf(g.id), tab === 'all' ? 'all' : 'active');
    for (const l of lines) {
      if (!hasAlert(l.alerts, DRAWDOWN_ALERTS)) continue;
      // AB#ST-005, criterion 2: a line without a document number cannot be one row per document number, so it is skipped.
      const key = l.documentNumber.trim();
      if (key === '') continue;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({
        grantId: g.id,
        documentNumber: l.documentNumber,
        alerts: [...l.alerts],
        fain: g.fain,
        recipient: g.recipient,
        obligationStart: l.obligationStart,
        obligationEnd: l.obligationEnd,
        people: g.people,
        portfolio: portfolios[g.id] ?? '',
        region: g.region ?? '',
        grantProgram: g.grantProgram ?? '',
        programOffice: g.programOffice ?? '',
        gsModule: g.gsModule ?? '',
      });
    }
  }
  return rows;
}

// AB#ST-005, criterion 2 / AB#PAM-10, FR-FLT-01 (AC3): the rows that match every filter box (a box with no value matches every row).
// A people box matches when one of the row's people of that role is selected; the Alert box when one of the row's alerts is.
export function filterDrawdownRows(rows: readonly DrawdownAlertRow[], filters: DrawdownAlertFilters): DrawdownAlertRow[] {
  return rows.filter((r) =>
    reportFilterMatches([r.portfolio], filters.portfolio ?? []) &&
    reportFilterMatches([r.region], filters.region ?? []) &&
    reportFilterMatches([r.grantProgram], filters.grantProgram ?? []) &&
    reportFilterMatches([r.programOffice], filters.programOffice ?? []) &&
    reportFilterMatches([r.recipient], filters.recipient ?? []) &&
    reportFilterMatches([r.gsModule], filters.gsModule ?? []) &&
    reportFilterMatches(r.people.GMS, filters.gms ?? []) &&
    reportFilterMatches(r.people.GMO, filters.gmo ?? []) &&
    reportFilterMatches(r.people.PO, filters.po) &&
    reportFilterMatches(r.people.PAO, filters.pao) &&
    reportFilterMatches(r.alerts, filters.alert ?? [])
  );
}

// AB#ST-005, AC1 / AC3 (BR-MET-03): each tile says whether it counts grants or document numbers.
export interface DrawdownTile {
  key: 'activeGrants' | 'noDrawdown90' | 'noDrawdown120' | 'noDrawdown180' | 'fullDrawdown120';
  label: string;
  unit: 'grants' | 'document numbers';
  count: number;
  // Only the first tile: the share of the active grants, as a whole percent; null when there are no active grants.
  percent?: number | null;
  // AB#ST-009, criterion 1: trend data of the tile (today's count, the count N days ago). Shown as "↓ n (x%) vs. N days ago".
  // Only set when an earlier count is available; the tiles without it show no trend line.
  trend?: { today: number; earlier: number; days: number };
}

// AB#ST-026, FR-UI-12 / AC1: the tiles, in the order shown on the page: the first (full width) counts active grants with a
// drawdown alert on an active document number, as a percent of the active grants. The next four (shown 2 by 2) count the
// document numbers of the tab with each alert.
export function drawdownTiles(
  rows: readonly DrawdownAlertRow[],
  activeGrants: readonly GrantRow[],
  linesOf: (grantId: number) => readonly PmsFinancialLine[]
): DrawdownTile[] {
  const withDrawdown = activeGrants.filter((g) =>
    filterFinancialLines(linesOf(g.id), 'active').some((l) => hasAlert(l.alerts, DRAWDOWN_ALERTS))
  ).length;
  const total = activeGrants.length;
  const countOf = (name: string) => rows.filter((r) => hasAlert(r.alerts, [name])).length;
  return [
    {
      key: 'activeGrants',
      label: 'Total Active Grants with Drawdown Alerts',
      unit: 'grants',
      count: withDrawdown,
      percent: total > 0 ? Math.round((withDrawdown / total) * 100) : null,
    },
    {
      key: 'noDrawdown90',
      label: 'No Drawdowns in First 90 Days',
      unit: 'document numbers',
      count: countOf('No Drawdown 90 Days'),
    },
    {
      key: 'noDrawdown120',
      label: 'No Drawdowns in First 120 Days',
      unit: 'document numbers',
      count: countOf('No Drawdown 120 Days'),
    },
    {
      key: 'noDrawdown180',
      label: 'No Drawdowns in First 180 Days',
      unit: 'document numbers',
      count: countOf('No Drawdown 180+ Days'),
    },
    {
      key: 'fullDrawdown120',
      label: 'Full Drawdowns in First 120 Days',
      unit: 'document numbers',
      count: countOf(FULL_DRAWDOWN_ALERT),
    },
  ];
}
