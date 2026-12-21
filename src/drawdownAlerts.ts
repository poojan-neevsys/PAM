// AB#ST-005, FR-RPT-04: the Drawdown Alerts report. One row per document number that carries a drawdown alert. The rules of the
// document numbers (Active / All) are those of the Financial Summary (financialSummary.ts).
import type { GrantRow } from './contactStore';
import { filterFinancialLines } from './financialSummary';
import type { PmsFinancialLine } from './financialSummary';

// AB#ST-005, criteria 1-3: the drawdown alert names. Assumption: the stored alert names are these texts (the same "No Drawdown"
// names as the Drawdowns card on Home and the grant tiles; the full drawdown name is assumed, the repository has no list of it).
export const NO_DRAWDOWN_ALERTS: readonly string[] = ['No Drawdown 90 Days', 'No Drawdown 120 Days', 'No Drawdown 180+ Days'];
export const FULL_DRAWDOWN_ALERT = 'Full Drawdown 120 Days';
export const DRAWDOWN_ALERTS: readonly string[] = [...NO_DRAWDOWN_ALERTS, FULL_DRAWDOWN_ALERT];

const norm = (v: string): string => v.trim().toLowerCase();
const wanted = (values: readonly string[]): string[] => values.map(norm).filter((v) => v !== '');
const hasAlert = (alerts: readonly string[], names: readonly string[]): boolean =>
  alerts.some((a) => names.some((n) => norm(n) === norm(a)));

// AB#ST-005, criterion 1: Active is the default tab (document numbers not CLOSED); All is every document number.
export type DrawdownTab = 'active' | 'all';
export function parseDrawdownTab(raw: string | null | undefined): DrawdownTab {
  return raw === 'all' ? 'all' : 'active';
}

// AB#PAM-14, G-RPT-34 (AC3-AC5): the filter boxes of the card, in the order of the spec (row 1: Portfolio to Recipient; row 2:
// GMM/MGM to Alert). The key is the row field or role the box filters; the label is the box's text.
export const DRAWDOWN_FILTER_FIELDS: { key: string; label: string }[] = [
  { key: 'portfolio', label: 'PORTFOLIO' },
  { key: 'region', label: 'REGION' },
  { key: 'grantProgram', label: 'GRANT PROGRAM' },
  { key: 'programOffice', label: 'PROGRAM OFFICE' },
  { key: 'recipient', label: 'RECIPIENT' },
  { key: 'gsModule', label: 'GMM/MGM' },
  { key: 'gms', label: 'GMS' },
  { key: 'gmo', label: 'GMO' },
  { key: 'po', label: 'PO' },
  { key: 'pao', label: 'PAO' },
  { key: 'alert', label: 'ALERT' },
];

// AB#ST-005, criterion 2 / AB#PAM-14, G-RPT-34: the selected values of each filter box (several values combine with OR; the boxes
// combine with AND).
export type DrawdownAlertFilters = Record<string, string[]>;

// AB#PAM-14, G-RPT-35 (AC6): the ALERT box opens on the four drawdown alerts when the request has no Alert parameter.
// The selected values of a Drawdown request (repeated parameters named by the box key, trimmed, blanks dropped).
export function drawdownFiltersFrom(p: URLSearchParams): DrawdownAlertFilters {
  const out: DrawdownAlertFilters = {};
  for (const f of DRAWDOWN_FILTER_FIELDS) {
    out[f.key] = p.getAll(f.key).map((v) => v.slice(0, 100).trim()).filter((v) => v !== '');
  }
  if (!p.has('alert')) out.alert = [...DRAWDOWN_ALERTS];
  return out;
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
  // AB#PAM-14, G-RPT-34 (AC3-AC4): the grant's Portfolio, Region, Grant Program, Program Office and GMM/MGM (the filter boxes).
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  gsModule: string;
  people: GrantRow['people'];
}

// AB#ST-005, criterion 2: one row per document number that has a drawdown alert. The grants are those of the tab
// (the caller passes them); the document numbers of the tab are the active ones on Active and every one on All.
// AB#PAM-14, G-RPT-34: portfolios are the grant's Portfolio by grant id (grantPortfolios), blank when not given.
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
        portfolio: portfolios[g.id] ?? '',
        region: g.region ?? '',
        grantProgram: g.grantProgram ?? '',
        programOffice: g.programOffice ?? '',
        gsModule: g.gsModule ?? '',
        people: g.people,
      });
    }
  }
  return rows;
}

// AB#ST-005, criterion 2 / AB#PAM-14, G-RPT-34 (AC5): the rows that match every filter box that has values; a box matches when one of
// the row's values for it equals a selected value (case-insensitive).
export function filterDrawdownRows(rows: readonly DrawdownAlertRow[], filters: DrawdownAlertFilters): DrawdownAlertRow[] {
  const valuesOf = (r: DrawdownAlertRow, key: string): string[] => {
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
    .map(([key, values]) => [key, wanted(values)] as const)
    .filter(([, values]) => values.length > 0);
  return rows.filter((r) =>
    boxes.every(([key, values]) => valuesOf(r, key).some((v) => values.includes(norm(v))))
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
