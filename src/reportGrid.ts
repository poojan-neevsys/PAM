import type { XlsxCell } from './xlsxExport';

// AB#PAM-10, FR-GRID-01, FR-EXP-01, FR-FLT-01 to FR-FLT-04, FR-RPT-01: the grid controls every report shares. The keyword search,
// the Excel export, the saved filters and the default filter are the same on every report; only the columns differ.
// This module holds the pure helpers (no React, no database), so the routes, the store and the screens use one copy.

// The reports that have the shared grid controls. The key names the grid (ids, the saved-filter grid and the manage link).
export const REPORT_GRIDS = {
  assignment: { key: 'assignment-alerts', name: 'Assignment Alerts', path: '/reports/assignment-alerts' },
  uei: { key: 'recipient-alerts', name: 'UEI Alerts', path: '/reports/recipient-alerts' },
  drawdown: { key: 'drawdown-alerts', name: 'Drawdown Alerts', path: '/reports/drawdown-alerts' },
  sf425: { key: 'sf425-alerts', name: 'SF-425 Alerts', path: '/reports/sf425-alerts' },
  amendment: { key: 'amendment-alerts', name: 'Amendment', path: '/reports/amendment-alerts' },
  ncc: { key: 'ncc-alerts', name: 'NCC', path: '/reports/ncc-alerts' },
  carryover: { key: 'carryover-alerts', name: 'Carryover', path: '/reports/carryover-alerts' },
  notes: { key: 'notes', name: 'Notes', path: '/reports/notes' },
  paymentRequests: { key: 'payment-request-alerts', name: 'Payment Requests Archive', path: '/reports/payment-request-alerts' },
} as const;

export type ReportGrid = (typeof REPORT_GRIDS)[keyof typeof REPORT_GRIDS];

// AB#PAM-10, FR-FLT-02: the saved filters of a report are stored under this grid id (PAM_USER_SAVED_FILTER.GRID_ID), so they never
// mix with the Grants filters.
export const reportSavedFilterGridId = (grid: ReportGrid): string => `report:${grid.key}`;

// The parameters of a report link that are not part of its filters: paging, the export flag and the save dialog state.
const CONTROL_PARAMS: readonly string[] = ['page', 'size', 'export', 'saved', 'saveError', 'saveFilter', 'q'];

// AB#PAM-10, FR-GRID-01: the keyword of a report request (the "q" parameter), trimmed and capped like the other grids.
export function reportKeywordFrom(p: URLSearchParams): string {
  return (p.get('q') ?? '').slice(0, 100).trim();
}

// AB#PAM-10, FR-GRID-01: a row matches the keyword when one of its shown values contains it (case-insensitive). An empty keyword
// matches every row. The cells are the row's exported values, so the search matches what the grid shows.
export function reportRowMatches(cells: XlsxCell[], keyword: string): boolean {
  const needle = keyword.trim().toLowerCase();
  if (needle === '') return true;
  return cells.some((c) => (typeof c === 'object' ? c.date : String(c)).toLowerCase().includes(needle));
}

// AB#PAM-10, FR-FLT-01 (AC3, criterion 3): one filter box matches a row when the row holds one of the selected values (case-insensitive);
// a box with no value selected matches every row. Each report ANDs its boxes, so combined filters narrow together.
export function reportFilterMatches(rowValues: readonly string[], selected: readonly string[]): boolean {
  const wanted = selected.map((v) => v.trim().toLowerCase()).filter((v) => v !== '');
  if (wanted.length === 0) return true;
  return rowValues.some((v) => wanted.includes(v.trim().toLowerCase()));
}

// The request's parameters without the paging and save controls (the link of the page itself).
function filterParams(p: URLSearchParams): URLSearchParams {
  const out = new URLSearchParams(p);
  for (const k of ['page', 'size', 'export', 'saved', 'saveError', 'saveFilter']) out.delete(k);
  return out;
}

// AB#PAM-10, FR-EXP-01: the link of the page without the export flag (the Back link of the export-too-large page).
export function reportBackHref(url: URL): string {
  const qs = filterParams(url.searchParams).toString();
  return qs === '' ? url.pathname : `${url.pathname}?${qs}`;
}

// AB#PAM-10, FR-EXP-01: the Export icon's link: the same request (search, filters and tab) with the export flag.
export function reportExportHref(url: URL): string {
  const p = filterParams(url.searchParams);
  p.set('export', '1');
  return `${url.pathname}?${p.toString()}`;
}

// AB#PAM-10, FR-FLT-02: the filter values of a report request that a saved filter keeps (every parameter that is not a control or
// the keyword; blanks dropped). The keyword is kept on its own.
export function reportSavedValues(p: URLSearchParams): Record<string, string[]> {
  const values: Record<string, string[]> = {};
  for (const k of Array.from(new Set(p.keys()))) {
    if (CONTROL_PARAMS.includes(k)) continue;
    const list = p.getAll(k).map((v) => v.slice(0, 100)).filter((v) => v.trim() !== '').slice(0, 100);
    if (list.length > 0) values[k.slice(0, 100)] = list;
  }
  return values;
}

// AB#PAM-10, FR-FLT-02 (criterion 3): the link that applies a saved filter: the report with its saved values and keyword.
export function reportSavedHref(path: string, values: Record<string, string[]>, keyword: string): string {
  const p = new URLSearchParams();
  for (const [k, list] of Object.entries(values)) for (const v of list) p.append(k, v);
  if (keyword.trim() !== '') p.set('q', keyword.trim());
  const qs = p.toString();
  return qs === '' ? path : `${path}?${qs}`;
}

// AB#PAM-10, FR-FLT-03: the value of a saved-filter JSON column, kept only as strings (anything else is dropped).
export function parseReportSavedValues(raw: string): Record<string, string[]> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
  const out: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(parsed as Record<string, unknown>).slice(0, 100)) {
    if (!Array.isArray(v)) continue;
    const list = v.filter((x): x is string => typeof x === 'string').slice(0, 100);
    if (list.length > 0) out[k.slice(0, 100)] = list;
  }
  return out;
}

// The report grids by key, for the saved-filters pages (?grid=<key>).
export function reportGridByKey(key: string | null): ReportGrid | undefined {
  if (key === null) return undefined;
  return Object.values(REPORT_GRIDS).find((g) => g.key === key);
}

// The report grid of a path (the Save Filters As… dialog returns to the report's page).
export function reportGridByPath(path: string): ReportGrid | undefined {
  return Object.values(REPORT_GRIDS).find((g) => g.path === path);
}
