// AB#ST-017 (FR-GDP-06, BR-MPA-31, BR-GEN-03, BR-GEN-12): the Financial Summary of a grant. One row per PMS document
// number line (FCO line). The values come from the PMS grant summary and line items through the system boundary; this
// module holds the rules only and does not talk to PMS.

import { EMPTY_VALUE, orEmptyDash } from './emptyValue';

// Toggle of the grid (criterion 2): Active shows document numbers not CLOSED; All shows every document number.
export type FinancialFilter = 'active' | 'all';
export const FINANCIAL_FILTERS: readonly FinancialFilter[] = ['active', 'all'];

// BR-MPA-31 / BR-GEN-12: one grant a document number links to, with that grant's PMS status. The list is kept in the
// grant order of the grant numbers.
export interface PmsGrantLink {
  grantNumber: string;
  pmsStatus: string;
}

// One PMS document number line (FCO line) of a grant. Amounts are US dollars. `expired` is null when PMS has no value.
export interface PmsFinancialLine {
  documentNumber: string;
  documentStatus: string;
  alerts: string[];
  fy: string;
  can: string;
  // Obligation period start and end (yyyy-mm-dd); empty when not recorded.
  obligationStart: string;
  obligationEnd: string;
  authorized: number;
  charged: number;
  disbursed: number;
  expired: number | null;
  grants: PmsGrantLink[];
}

// AB#ST-017, criterion 2: a document number is Active unless its status is CLOSED.
export function isActiveDocument(documentStatus: string): boolean {
  return documentStatus.trim().toUpperCase() !== 'CLOSED';
}

// AB#ST-017, criterion 2: the lines shown for a toggle value. Active keeps the document numbers that are not CLOSED.
export function filterFinancialLines(lines: readonly PmsFinancialLine[], filter: FinancialFilter): PmsFinancialLine[] {
  return filter === 'all' ? [...lines] : lines.filter((l) => isActiveDocument(l.documentStatus));
}

// The toggle value of a query value; anything other than "all" is Active (the default).
export function parseFinancialFilter(raw: string | null | undefined): FinancialFilter {
  return raw === 'all' ? 'all' : 'active';
}

// Rounds to cents so that the subtraction does not show binary floating point noise.
const toCents = (value: number): number => Math.round(value * 100) / 100;

// AB#ST-017, criteria 5-6 (BR-GEN-03): Remaining = Authorized - Disbursed - Expired when Authorized > 0, never below 0;
// otherwise 0. A missing (null) expired amount counts as 0 in the subtraction.
export function remainingAmount(authorized: number, disbursed: number, expired: number | null): number {
  if (!Number.isFinite(authorized) || authorized <= 0) return 0;
  const d = Number.isFinite(disbursed) ? disbursed : 0;
  const e = expired !== null && Number.isFinite(expired) ? expired : 0;
  return toCents(Math.max(0, authorized - d - e));
}

// AB#ST-017, criterion 4 (AC2): US dollars with a $ sign, thousands separators and cents (e.g. $1,234.50).
// A value PMS does not provide shows an en dash.
export function formatUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return EMPTY_VALUE;
  const cents = toCents(Math.abs(value));
  const body = cents.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return value < 0 ? `-$${body}` : `$${body}`;
}

// AB#ST-017, criterion 1: one display row of the grid (text already formatted for the cells).
export interface FinancialSummaryRow {
  documentNumber: string;
  alerts: string[];
  fy: string;
  can: string;
  // One entry per grant, in grant order (criterion 3); a single entry for a document number of one grant.
  pmsStatuses: string[];
  obligationPeriod: string;
  authorized: string;
  charged: string;
  disbursed: string;
  expired: string;
  remaining: string;
}

// AB#PAM-14, U-15.3 G-GDP-12 (AC3): a stored yyyy-mm-dd day as M/D/YYYY (e.g. 7/1/2024). Any other text is shown as stored.
export function usDateText(value: string): string {
  const t = value.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  return m ? `${Number(m[2])}/${Number(m[3])}/${m[1]}` : t;
}

// AB#ST-017, criteria 1-6: the display rows for a toggle value.
export function financialSummaryRows(lines: readonly PmsFinancialLine[], filter: FinancialFilter): FinancialSummaryRow[] {
  return filterFinancialLines(lines, filter).map((l) => {
    // AB#PAM-14, U-15.3 G-GDP-12 (AC3): "7/1/2024 - 8/31/2026"; an empty side shows an en dash.
    const period =
      l.obligationStart.trim() === '' && l.obligationEnd.trim() === ''
        ? EMPTY_VALUE
        : `${orEmptyDash(usDateText(l.obligationStart))} - ${orEmptyDash(usDateText(l.obligationEnd))}`;
    // BR-MPA-31 (AC3): each grant's PMS status on its own line, in the order of the grant numbers.
    const pmsStatuses = l.grants.length === 0 ? [EMPTY_VALUE] : l.grants.map((g) => orEmptyDash(g.pmsStatus));
    return {
      documentNumber: orEmptyDash(l.documentNumber),
      alerts: l.alerts,
      fy: orEmptyDash(l.fy),
      can: orEmptyDash(l.can),
      pmsStatuses,
      obligationPeriod: period,
      authorized: formatUsd(l.authorized),
      charged: formatUsd(l.charged),
      disbursed: formatUsd(l.disbursed),
      expired: formatUsd(l.expired),
      remaining: formatUsd(remainingAmount(l.authorized, l.disbursed, l.expired)),
    };
  });
}
