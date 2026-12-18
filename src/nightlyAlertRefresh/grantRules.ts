import { DatabaseSync } from 'node:sqlite';
import { AlertCandidate, AlertRule, FainRow, isActiveAssignment, isActiveDocument, parseRoles, remainingAmount, selectAll, zonedDate } from './shared';

interface GrantIdRow {
  id: number;
  fain: string;
}

interface AssignmentRoleRow {
  grantId: number;
  role: string;
  startDate: string | null;
  endDate: string | null;
}

// AB#ST-018, BR-ALR-10 (criteria 1-3): the grants that are not CLOSED and have no active assignment with the role.
// An assignment is active by BR-ASG-01 (isActiveAssignment on the run's Eastern day). The stored assignments have no
// active flag, so every stored assignment with a name is treated as flagged active (assumption).
function grantsMissingRole(db: DatabaseSync, role: string, now: Date): FainRow[] {
  const today = zonedDate(now);
  const grants = selectAll<GrantIdRow>(
    db,
    `SELECT id AS id, fain AS fain FROM grant_record
     WHERE UPPER(TRIM(COALESCE(status, ''))) NOT IN ('CLOSED', 'C')
     ORDER BY fain`
  );
  const assignments = selectAll<AssignmentRoleRow>(
    db,
    `SELECT grant_id AS grantId, role AS role, start_date AS startDate, end_date AS endDate FROM grant_assignment
     WHERE TRIM(COALESCE(name, '')) <> ''`
  );
  const rolesByGrant = new Map<number, Set<string>>();
  for (const a of assignments) {
    if (!isActiveAssignment({ active: true, startDate: a.startDate, endDate: a.endDate }, today)) continue;
    const held = rolesByGrant.get(a.grantId) ?? new Set<string>();
    for (const r of parseRoles(a.role)) held.add(r.toUpperCase());
    rolesByGrant.set(a.grantId, held);
  }
  return grants
    .filter((g) => !(rolesByGrant.get(g.id)?.has(role) ?? false))
    .map((g) => ({ fain: g.fain }));
}

// AB#ST-018, BR-ALR-10: one "No <role>" alert per grant that is not CLOSED and has no active assignment with the role.
export function missingRoleRule(code: string, name: string, role: string): AlertRule {
  return {
    code,
    name,
    subjectKind: 'GRANT',
    evaluate: (db, now = new Date()) =>
      grantsMissingRole(db, role, now).map((r) => ({ subjectKey: r.fain, grantFain: r.fain })),
  };
}

interface CarryoverGrantRow {
  id: number;
  fain: string;
  projectEnd: string;
}

export interface CarryoverBudgetRow {
  grantId: number;
  documentNumber: string;
  budgetStart: string;
  budgetEnd: string;
}

interface CarryoverLineRow {
  grantId: number;
  documentNumber: string;
  documentStatus: string;
  authorized: number;
  disbursed: number;
  expired: number | null;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

// AB#ST-019, criterion 1 (BR-ALR-20): the same day one year earlier (29 February falls back to 28 February in a common year).
function oneYearBefore(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const year = y - 1;
  const lastDay = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return `${String(year).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(Math.min(d, lastDay)).padStart(2, '0')}`;
}

// A yyyy-mm-dd day (first 10 characters, trimmed), or '' when the value is not a real calendar day.
export function isoDay(value: unknown): string {
  if (typeof value !== 'string') return '';
  const s = value.trim().slice(0, 10);
  if (!ISO_DAY.test(s)) return '';
  // Date.parse normalizes impossible dates (2025-02-30 becomes 2025-03-02), so the parsed UTC date must give back the
  // same yyyy-mm-dd value, otherwise the day is rejected.
  const parsed = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== s) return '';
  return s;
}

// Key of one document number on one grant (the same document number can sit on several grants).
export const grantDocumentKey = (grantId: number, documentNumber: string): string => JSON.stringify([grantId, documentNumber.trim()]);

// AB#ST-019, criterion 1 (BR-ALR-20): Carryover Available. The grant is not CLOSED, discretionary and its current budget
// ends before the grant end date (the current budget is the document budget with the latest start). The current budget end
// must not fall in the grant's final year (the year up to the grant end date, i.e. after the grant end date minus one year).
// At least one earlier document number (its minimum budget start is before the current budget start) must have Remaining > 0
// on its active PMS lines.
// Assumptions: the grant end date is grant_record.project_period_end; a grant is discretionary when its stored funding_type
// is DISCRETIONARY (a grant with no stored funding type is not discretionary, so it gets no alert); the Remaining rule is
// BR-GEN-03 (remainingAmount) on the active document lines.
export function carryoverAvailableCandidates(db: DatabaseSync): AlertCandidate[] {
  const grants = selectAll<CarryoverGrantRow>(
    db,
    `SELECT id AS id, fain AS fain, project_period_end AS projectEnd FROM grant_record
     WHERE UPPER(TRIM(COALESCE(status, ''))) NOT IN ('CLOSED', 'C')
       AND UPPER(TRIM(COALESCE(funding_type, ''))) = 'DISCRETIONARY'
     ORDER BY fain`
  );
  const budgets = selectAll<CarryoverBudgetRow>(
    db,
    `SELECT grant_id AS grantId, document_number AS documentNumber, budget_start AS budgetStart, budget_end AS budgetEnd
     FROM grant_document_budget WHERE TRIM(document_number) <> '' ORDER BY id`
  );
  const lines = selectAll<CarryoverLineRow>(
    db,
    `SELECT grant_id AS grantId, document_number AS documentNumber, document_status AS documentStatus,
            authorized AS authorized, disbursed AS disbursed, expired AS expired
     FROM grant_pms_fco_line WHERE TRIM(document_number) <> ''`
  );

  const budgetsByGrant = new Map<number, CarryoverBudgetRow[]>();
  for (const b of budgets) {
    const list = budgetsByGrant.get(Number(b.grantId)) ?? [];
    list.push(b);
    budgetsByGrant.set(Number(b.grantId), list);
  }
  // Remaining per document number on a grant, over the active (not CLOSED) lines only.
  const remainingByDocument = new Map<string, number>();
  for (const l of lines) {
    if (!isActiveDocument(String(l.documentStatus ?? ''))) continue;
    const key = grantDocumentKey(Number(l.grantId), String(l.documentNumber ?? ''));
    const expired = l.expired === null || l.expired === undefined ? null : Number(l.expired);
    remainingByDocument.set(key, (remainingByDocument.get(key) ?? 0) + remainingAmount(Number(l.authorized), Number(l.disbursed), expired));
  }

  const out: AlertCandidate[] = [];
  for (const g of grants) {
    const projectEnd = isoDay(g.projectEnd);
    if (projectEnd === '') continue;
    const rows = (budgetsByGrant.get(Number(g.id)) ?? []).filter((b) => isoDay(b.budgetStart) !== '');
    if (rows.length === 0) continue;
    // The current budget: the document budget with the latest start (the first one kept when starts tie).
    let current = rows[0];
    for (const b of rows) {
      if (isoDay(b.budgetStart) > isoDay(current.budgetStart)) current = b;
    }
    const currentStart = isoDay(current.budgetStart);
    const currentEnd = isoDay(current.budgetEnd);
    if (currentEnd === '' || currentEnd >= projectEnd) continue;
    // Not in the grant's final year: the current budget end is not after the grant end date minus one year.
    if (currentEnd > oneYearBefore(projectEnd)) continue;
    // Minimum budget start per document number on this grant.
    const minStartByDocument = new Map<string, string>();
    for (const b of rows) {
      const doc = String(b.documentNumber ?? '').trim();
      const start = isoDay(b.budgetStart);
      const prev = minStartByDocument.get(doc);
      if (prev === undefined || start < prev) minStartByDocument.set(doc, start);
    }
    const carriesOver = [...minStartByDocument].some(
      ([doc, minStart]) => minStart < currentStart && (remainingByDocument.get(grantDocumentKey(Number(g.id), doc)) ?? 0) > 0
    );
    if (carriesOver) out.push({ subjectKey: g.fain, grantFain: g.fain });
  }
  return out;
}
