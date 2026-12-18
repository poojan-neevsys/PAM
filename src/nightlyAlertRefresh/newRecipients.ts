import { currentBudgetByGrant, wholeDaysBetween } from './applications';
import { CarryoverBudgetRow, isoDay } from './grantRules';
import { AlertCandidate, isClosedGrantStatus } from './shared';

// AB#ST-036, BR-ALR-60 (criteria 1-2): New Recipient. A grant is new when it is not CLOSED, its current budget period starts on
// the grant start date (budget start = project period start) and the grant started 365 days ago or less.
// The recipient gets New Recipient when every one of its grants that is not CLOSED is new, it has at least one such grant, and
// it has no CLOSED grant or every CLOSED grant ended 1,460 days (4 years) or more ago.
// Assumptions: the grant start date is grant_record.project_period_start; the closed grant end date is
// grant_record.project_period_end (a CLOSED grant with no recorded end date blocks the alert); the current budget is the
// document budget with the latest start (as in the carryover and NCC rules); a grant starting after today is not new.
const NEW_GRANT_MAX_DAYS = 365;

const NEW_RECIPIENT_CLOSED_MIN_DAYS = 1460;

export interface NewRecipientGrantRow {
  grantId: number;
  fain?: string | null;
  recipient: string | null;
  status: string | null;
  projectStart: string | null;
  projectEnd: string | null;
}

// AB#ST-036, BR-ALR-60: one candidate per recipient (the recipient name, as the recipient alerts are stored).
export function newRecipientCandidates(
  rows: readonly NewRecipientGrantRow[],
  budgets: readonly CarryoverBudgetRow[],
  today: string
): AlertCandidate[] {
  const todayDay = isoDay(today);
  if (todayDay === '') return [];
  const currentBudget = currentBudgetByGrant(budgets);
  const byRecipient = new Map<string, { active: number; newGrants: number; closedAllowed: boolean }>();
  for (const g of rows) {
    const recipient = String(g.recipient ?? '').trim();
    if (recipient === '') continue;
    let agg = byRecipient.get(recipient);
    if (agg === undefined) {
      agg = { active: 0, newGrants: 0, closedAllowed: true };
      byRecipient.set(recipient, agg);
    }
    if (isClosedGrantStatus(g.status)) {
      // The closed grants must have ended 1,460 days or more ago (a missing end date does not qualify).
      const end = isoDay(g.projectEnd);
      if (end === '' || wholeDaysBetween(end, todayDay) < NEW_RECIPIENT_CLOSED_MIN_DAYS) agg.closedAllowed = false;
      continue;
    }
    agg.active += 1;
    if (isNewGrant(g, currentBudget, todayDay)) agg.newGrants += 1;
  }
  const out: AlertCandidate[] = [];
  for (const [recipient, agg] of byRecipient) {
    if (agg.active > 0 && agg.closedAllowed && agg.newGrants === agg.active) out.push({ subjectKey: recipient, grantFain: null });
  }
  return out;
}

// AB#ST-036, BR-ALR-60 (criterion 3): New Recipient on every grant of a qualifying recipient (all of its grants, CLOSED ones included),
// so Grant Detail, the grant grids and the grant filters show it. One candidate per grant FAIN.
export function newRecipientGrantCandidates(
  rows: readonly NewRecipientGrantRow[],
  budgets: readonly CarryoverBudgetRow[],
  today: string
): AlertCandidate[] {
  const recipients = new Set(newRecipientCandidates(rows, budgets, today).map((c) => c.subjectKey));
  const out = new Map<string, AlertCandidate>();
  for (const g of rows) {
    const recipient = String(g.recipient ?? '').trim();
    const fain = String(g.fain ?? '').trim();
    if (fain === '' || out.has(fain) || !recipients.has(recipient)) continue;
    out.set(fain, { subjectKey: fain, grantFain: fain });
  }
  return [...out.values()];
}

// AB#ST-036, BR-ALR-60: a grant that is not CLOSED is new when its current budget starts on the grant start date and the grant
// started 0 to 365 days before today.
function isNewGrant(
  g: NewRecipientGrantRow,
  currentBudget: ReadonlyMap<number, CarryoverBudgetRow>,
  todayDay: string
): boolean {
  const start = isoDay(g.projectStart);
  if (start === '') return false;
  const budget = currentBudget.get(Number(g.grantId));
  if (budget === undefined || isoDay(budget.budgetStart) !== start) return false;
  const daysSinceStart = wholeDaysBetween(start, todayDay);
  return daysSinceStart >= 0 && daysSinceStart <= NEW_GRANT_MAX_DAYS;
}
