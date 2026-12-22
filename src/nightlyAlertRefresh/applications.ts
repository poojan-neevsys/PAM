import { CarryoverBudgetRow, isoDay } from './grantRules';
import { AlertCandidate, daysSinceReceived, isClosedGrantStatus } from './shared';

// AB#ST-025, BR-ALR-44 (criteria 1-2): PAA Active 45+ Days. A Post-Award Amendment that is not complete, on a grant that is not
// CLOSED, whose days since Date Received (Eastern day of the run) are 45 or more and less than 365. A stored date that is not
// a real calendar day gives no alert.
// Assumption: "complete" is the status "Complete" or "Completed" (any letter case), as in amendmentAlerts.ts.
const PAA_COMPLETE_STATUSES: readonly string[] = ['complete', 'completed'];

const PAA_ACTIVE_MIN_DAYS = 45;

const PAA_ACTIVE_MAX_DAYS = 365;

export interface PaaActiveRow {
  applicationNumber: string;
  fain: string;
  dateReceived: string;
  status: string;
}

// AB#ST-025 / AB#ST-026: the open PAA rows whose days since Date Received (Eastern run day) fall in [minDays, maxDays) (maxDays
// omitted = no upper bound). One candidate per application number.
function paaActiveCandidates(rows: readonly PaaActiveRow[], today: string, minDays: number, maxDays?: number): AlertCandidate[] {
  // The Eastern run day must be a real calendar day; otherwise no day count can be trusted and no alert is raised.
  const todayDay = isoDay(today);
  if (todayDay === '') return [];
  // The Eastern day of the run as a UTC midnight, the form daysSinceReceived reads its calendar day from.
  const todayDate = new Date(`${todayDay}T00:00:00Z`);
  const out = new Map<string, AlertCandidate>();
  for (const r of rows) {
    const app = String(r.applicationNumber ?? '').trim();
    if (app === '' || out.has(app)) continue;
    if (PAA_COMPLETE_STATUSES.includes(String(r.status ?? '').trim().toLowerCase())) continue;
    // daysSinceReceived gives null for an invalid Date Received (not a real calendar day); a null or non-finite count is never alerted.
    const days = daysSinceReceived(String(r.dateReceived ?? ''), todayDate);
    if (days === null || !Number.isFinite(days)) continue;
    if (days < minDays) continue;
    if (maxDays !== undefined && days >= maxDays) continue;
    out.set(app, { subjectKey: app, grantFain: r.fain });
  }
  return [...out.values()];
}

export function paaActive45Candidates(rows: readonly PaaActiveRow[], today: string): AlertCandidate[] {
  return paaActiveCandidates(rows, today, PAA_ACTIVE_MIN_DAYS, PAA_ACTIVE_MAX_DAYS);
}

// AB#ST-026, BR-ALR-45 (criterion 1): PAA Active 1+ Year. A Post-Award Amendment that is not complete, on a grant that is not
// CLOSED, whose days since Date Received (Eastern day of the run) are 365 or more. Same day rules as PAA Active 45+ Days.
const PAA_ACTIVE_1YR_MIN_DAYS = 365;

export function paaActive1YearCandidates(rows: readonly PaaActiveRow[], today: string): AlertCandidate[] {
  return paaActiveCandidates(rows, today, PAA_ACTIVE_1YR_MIN_DAYS);
}

// AB#ST-027, criterion 1 (BR-ALR-46): PAA Past End Date. A Post-Award Amendment that is not complete, whose grant is CLOSED or
// whose grant end date is on or before today (Eastern day of the run). Unlike the Active rules, a CLOSED grant is not excluded.
// Assumptions: the grant end date is grant_record.project_period_end (as in the carryover rule); a missing or invalid end date
// does not raise the alert on its own; CLOSED is the stored status CLOSED or the PMS code C.
// First match wins, in the order of the rules: an amendment that is PAA Active 45+ Days or 1+ Year is not also Past End Date.
export interface PaaPastEndRow {
  applicationNumber: string;
  fain: string;
  dateReceived?: string;
  status: string;
  grantStatus: string | null;
  projectEnd: string | null;
}

export function paaPastEndCandidates(rows: readonly PaaPastEndRow[], today: string): AlertCandidate[] {
  const todayDay = isoDay(today);
  if (todayDay === '') return [];
  const out = new Map<string, AlertCandidate>();
  for (const r of rows) {
    const app = String(r.applicationNumber ?? '').trim();
    if (app === '' || out.has(app)) continue;
    if (PAA_COMPLETE_STATUSES.includes(String(r.status ?? '').trim().toLowerCase())) continue;
    const grantClosed = ['CLOSED', 'C'].includes(String(r.grantStatus ?? '').trim().toUpperCase());
    // yyyy-mm-dd strings order the same as the days they name, so a plain comparison is the "on or before today" test.
    const projectEnd = isoDay(r.projectEnd);
    const endPassed = projectEnd !== '' && projectEnd <= todayDay;
    if (!grantClosed && !endPassed) continue;
    const days = daysSinceReceived(r.dateReceived ?? '', new Date(`${todayDay}T00:00:00Z`));
    if (!grantClosed && days !== null && days >= PAA_ACTIVE_MIN_DAYS) continue;
    out.set(app, { subjectKey: app, grantFain: r.fain });
  }
  return [...out.values()];
}

// AB#ST-028, criterion 1 (BR-ALR-47): NCC 90 Days Until Close. An NCC that is not complete, on a grant that is not CLOSED, is raised
// when days (current budget end date minus today) are 31 to 90 inclusive and the current budget is not the last budget period.
// Assumptions: the current budget is the document budget with the latest start (as in carryoverAvailableCandidates); the last
// budget period is one whose end date is on or after the grant end date (grant_record.project_period_end), so a budget with no
// recorded grant end date is not treated as the last one; "Complete" is the completed NCC status (as in ncc.ts).
const NCC_COMPLETE_STATUS = 'complete';

const NCC_90_MIN_DAYS = 31;

const NCC_90_MAX_DAYS = 90;

// AB#ST-029, criterion 1 (BR-ALR-48): NCC 30 Days Until Close is raised when days are 0 to 30 inclusive; the other conditions are the same.
const NCC_30_MIN_DAYS = 0;

const NCC_30_MAX_DAYS = 30;

export interface NccApplicationRow {
  applicationNumber: string;
  grantId: number;
  fain: string;
  status: string;
  projectEnd: string | null;
}

export function ncc90DaysCandidates(
  nccs: readonly NccApplicationRow[],
  budgets: readonly CarryoverBudgetRow[],
  today: string
): AlertCandidate[] {
  return nccDaysUntilCloseCandidates(nccs, budgets, today, NCC_90_MIN_DAYS, NCC_90_MAX_DAYS);
}

// AB#ST-029, criterion 1 (BR-ALR-48): NCC 30 Days Until Close candidates (see nccDaysUntilCloseCandidates, days 0 to 30).
export function ncc30DaysCandidates(
  nccs: readonly NccApplicationRow[],
  budgets: readonly CarryoverBudgetRow[],
  today: string
): AlertCandidate[] {
  return nccDaysUntilCloseCandidates(nccs, budgets, today, NCC_30_MIN_DAYS, NCC_30_MAX_DAYS);
}

// Whole days from one yyyy-mm-dd day to another (negative when the second is earlier). Both days are validated by isoDay first.
export function wholeDaysBetween(fromDay: string, toDay: string): number {
  return Math.round((Date.parse(`${toDay}T00:00:00Z`) - Date.parse(`${fromDay}T00:00:00Z`)) / (24 * 60 * 60 * 1000));
}

// The current budget per grant: the budget with the latest start (the first one kept when starts tie).
export function currentBudgetByGrant(budgets: readonly CarryoverBudgetRow[]): Map<number, CarryoverBudgetRow> {
  const currentBudget = new Map<number, CarryoverBudgetRow>();
  for (const b of budgets) {
    const start = isoDay(b.budgetStart);
    if (start === '') continue;
    const prev = currentBudget.get(Number(b.grantId));
    if (prev === undefined || start > isoDay(prev.budgetStart)) currentBudget.set(Number(b.grantId), b);
  }
  return currentBudget;
}

// The NCC Days Until Close candidates: the NCCs that are not complete, whose days until the current budget end (inclusive window
// minDays to maxDays) fall in the window, and whose current budget is not the last budget period. One candidate per application number.
function nccDaysUntilCloseCandidates(
  nccs: readonly NccApplicationRow[],
  budgets: readonly CarryoverBudgetRow[],
  today: string,
  minDays: number,
  maxDays: number
): AlertCandidate[] {
  const todayDay = isoDay(today);
  if (todayDay === '') return [];
  const currentBudget = currentBudgetByGrant(budgets);
  const out = new Map<string, AlertCandidate>();
  for (const n of nccs) {
    const app = String(n.applicationNumber ?? '').trim();
    if (app === '' || out.has(app)) continue;
    if (String(n.status ?? '').trim().toLowerCase() === NCC_COMPLETE_STATUS) continue;
    const current = currentBudget.get(Number(n.grantId));
    if (current === undefined) continue;
    const budgetEnd = isoDay(current.budgetEnd);
    if (budgetEnd === '') continue;
    // Not the last budget period: the budget ends before the grant end date.
    const projectEnd = isoDay(n.projectEnd);
    if (projectEnd !== '' && budgetEnd >= projectEnd) continue;
    // Whole days from today to the current budget end (negative once it has passed).
    const days = wholeDaysBetween(todayDay, budgetEnd);
    if (days < minDays || days > maxDays) continue;
    out.set(app, { subjectKey: app, grantFain: n.fain });
  }
  return [...out.values()];
}

// AB#ST-030, criterion 1 (BR-ALR-49): NCC Past End Date. An NCC that is not complete is raised when its grant is CLOSED, or its grant
// end date is on or before today (Eastern day of the run), or its current budget is the last budget period.
// Assumptions: CLOSED is the stored status CLOSED or the PMS code C; the grant end date is grant_record.project_period_end; the
// current budget and the last budget period are as in the NCC Days Until Close rules (the last budget period ends on or after the
// grant end date); a missing or invalid end date does not raise the alert on its own.
export interface NccPastEndRow extends NccApplicationRow {
  grantStatus: string | null;
}

export function nccPastEndCandidates(
  nccs: readonly NccPastEndRow[],
  budgets: readonly CarryoverBudgetRow[],
  today: string
): AlertCandidate[] {
  const todayDay = isoDay(today);
  if (todayDay === '') return [];
  const currentBudget = currentBudgetByGrant(budgets);
  const out = new Map<string, AlertCandidate>();
  for (const n of nccs) {
    const app = String(n.applicationNumber ?? '').trim();
    if (app === '' || out.has(app)) continue;
    if (String(n.status ?? '').trim().toLowerCase() === NCC_COMPLETE_STATUS) continue;
    const grantClosed = ['CLOSED', 'C'].includes(String(n.grantStatus ?? '').trim().toUpperCase());
    // yyyy-mm-dd strings order the same as the days they name, so a plain comparison is the "on or before today" test.
    const projectEnd = isoDay(n.projectEnd);
    const endPassed = projectEnd !== '' && projectEnd <= todayDay;
    const current = currentBudget.get(Number(n.grantId));
    const budgetEnd = current === undefined ? '' : isoDay(current.budgetEnd);
    const lastBudgetPeriod = projectEnd !== '' && budgetEnd !== '' && budgetEnd >= projectEnd;
    if (!grantClosed && !endPassed && !lastBudgetPeriod) continue;
    out.set(app, { subjectKey: app, grantFain: n.fain });
  }
  return [...out.values()];
}

// AB#ST-031, criteria 1 (BR-ALR-50a): PAA Open / NCC Open. An open application (status Open) on a grant that is not CLOSED, that has
// none of the other alerts for its type. The other PAA alerts are PAA Active 45+ Days, PAA Active 1+ Year and PAA Past End Date; the
// other NCC alerts are NCC 90 Days Until Close, NCC 30 Days Until Close and NCC Past End Date. One candidate per application number.
// Assumption: the open status is the stored status "Open" (as the former Open Application rule), compared after trimming.
interface OpenApplicationRow {
  applicationNumber: string;
  fain: string;
  status: string;
  grantStatus: string | null;
}

// The open applications with no other alert (the other alerts are given as candidates of the same type).
function openApplicationCandidates(rows: readonly OpenApplicationRow[], otherAlerts: readonly AlertCandidate[]): AlertCandidate[] {
  const otherApps = new Set(otherAlerts.map((c) => c.subjectKey));
  const out = new Map<string, AlertCandidate>();
  for (const r of rows) {
    const app = String(r.applicationNumber ?? '').trim();
    if (app === '' || out.has(app) || otherApps.has(app)) continue;
    if (String(r.status ?? '').trim() !== 'Open') continue;
    if (isClosedGrantStatus(r.grantStatus)) continue;
    out.set(app, { subjectKey: app, grantFain: r.fain });
  }
  return [...out.values()];
}

// AB#ST-031, criterion 1 (BR-ALR-50a): PAA Open. The PAA Active rules exclude CLOSED grants; PAA Past End Date does not.
export interface PaaOpenRow extends PaaActiveRow, PaaPastEndRow {
  dateReceived: string;
}

export function paaOpenCandidates(rows: readonly PaaOpenRow[], today: string): AlertCandidate[] {
  const notClosed = rows.filter((r) => !isClosedGrantStatus(r.grantStatus));
  const others = [
    ...paaActive45Candidates(notClosed, today),
    ...paaActive1YearCandidates(notClosed, today),
    ...paaPastEndCandidates(rows, today),
  ];
  return openApplicationCandidates(rows, others);
}

// AB#ST-031, criterion 1 (BR-ALR-50a): NCC Open. The NCC Days Until Close rules exclude CLOSED grants; NCC Past End Date does not.
export interface NccOpenRow extends NccPastEndRow {}

export function nccOpenCandidates(
  nccs: readonly NccOpenRow[],
  budgets: readonly CarryoverBudgetRow[],
  today: string
): AlertCandidate[] {
  const notClosed = nccs.filter((n) => !isClosedGrantStatus(n.grantStatus));
  const others = [
    ...ncc90DaysCandidates(notClosed, budgets, today),
    ...ncc30DaysCandidates(notClosed, budgets, today),
    ...nccPastEndCandidates(nccs, budgets, today),
  ];
  return openApplicationCandidates(nccs, others);
}
