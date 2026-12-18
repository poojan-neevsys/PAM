import { DatabaseSync } from 'node:sqlite';
import type * as AlertMetricsSnapshot from './alertMetricsSnapshot';
import type * as MpaIntake from './mpaIntake';
import type * as ContactStore from './contactStore';
import type * as FinancialSummary from './financialSummary';
import type * as AlertCatalogue from './alertCatalogue';
import type * as CalculatedColumns from './calculatedColumns';

// Loading rule: the unit tests load this file from source as an ES module, where a relative import needs a file extension, so
// this file has no load-time relative import (the same rule as contactStore.ts). The helpers of the other modules are required
// on first use (the build is CommonJS, see tsconfig.json). The pure rule calculations use local copies of the two date helpers
// they need (daysSinceReceived and isClosedGrantStatus, as in postAwardAmendments.ts). Keep the copies in step.
function alertMetricsSnapshotModule(): typeof AlertMetricsSnapshot {
  return require('./alertMetricsSnapshot');
}
function mpaIntakeModule(): typeof MpaIntake {
  return require('./mpaIntake');
}
function contactStoreModule(): typeof ContactStore {
  return require('./contactStore');
}
function financialSummaryModule(): typeof FinancialSummary {
  return require('./financialSummary');
}
function alertCatalogueModule(): typeof AlertCatalogue {
  return require('./alertCatalogue');
}
function calculatedColumnsModule(): typeof CalculatedColumns {
  return require('./calculatedColumns');
}

function zonedDate(instant: Date): string {
  return alertMetricsSnapshotModule().zonedDate(instant);
}
function ensureAlertMetricSchema(db: DatabaseSync): void {
  alertMetricsSnapshotModule().ensureAlertMetricSchema(db);
}
function storeAlertMetricsSnapshot(db: DatabaseSync, metricDate: string, capturedAt: Date): void {
  alertMetricsSnapshotModule().storeAlertMetricsSnapshot(db, metricDate, capturedAt);
}
function ensureMpaIntakeSchema(db: DatabaseSync): void {
  mpaIntakeModule().ensureMpaIntakeSchema(db);
}
function isActiveAssignment(...args: Parameters<typeof ContactStore.isActiveAssignment>) {
  return contactStoreModule().isActiveAssignment(...args);
}
function parseRoles(...args: Parameters<typeof ContactStore.parseRoles>) {
  return contactStoreModule().parseRoles(...args);
}
function isActiveDocument(...args: Parameters<typeof FinancialSummary.isActiveDocument>) {
  return financialSummaryModule().isActiveDocument(...args);
}
function remainingAmount(...args: Parameters<typeof FinancialSummary.remainingAmount>) {
  return financialSummaryModule().remainingAmount(...args);
}
function sf425ReportTileCounts(...args: Parameters<typeof AlertCatalogue.sf425ReportTileCounts>) {
  return alertCatalogueModule().sf425ReportTileCounts(...args);
}

// Same as daysSinceReceived in postAwardAmendments.ts (AB#ST-019, criterion 1): whole UTC days from Date Received to today, null
// when the Date Received is not a real calendar day.
const DAYS_SINCE_RECEIVED_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY_LOCAL = 86400000;
function daysSinceReceived(dateReceived: string, today: Date): number | null {
  const m = DAYS_SINCE_RECEIVED_PATTERN.exec(dateReceived.trim().slice(0, 10));
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const receivedDate = new Date(Date.UTC(year, month - 1, day));
  if (receivedDate.getUTCFullYear() !== year || receivedDate.getUTCMonth() !== month - 1 || receivedDate.getUTCDate() !== day) {
    return null;
  }
  const now = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((now - receivedDate.getTime()) / MS_PER_DAY_LOCAL);
}

// Same as isClosedGrantStatus in postAwardAmendments.ts: the stored status CLOSED or the PMS code C.
function isClosedGrantStatus(status: string | null | undefined): boolean {
  return ['CLOSED', 'C'].includes(String(status ?? '').trim().toUpperCase());
}

// AB#ST-012 (FR-ALR-01, PF-09): the nightly alert refresh. After the nightly load every alert is recalculated, the
// active alerts are stored in GMPA_ALERT (one row per alert on a grant, document number, SF-425 report, application or
// recipient), and each alert raised or cleared by the run is recorded in GMPA_ALERT_EVENT.
// AB#ST-013, criterion 1: payment request alerts (BR-MPA-70) are not part of this refresh; they are calculated live from
// the due time and status (paymentRequestAlerts.ts, contactStore.ts).
// Assumption: the BR-ALR rule text and GMPA_METRIC are not in the repository, so the alert types below are demo rules
// over grant_record, grant_assignment, grant_pms_fco_line (documents and SF-425 reports), grant_paa and grant_ncc
// (applications). SF-425 reports are read from grant_sf425_report (created by ensureAlertSchema); the SOURCE that fills it
// is not defined in this repository, so SF425_DELINQUENT returns nothing until such an ingestion exists. A rule is added
// by adding an entry to ALERT_RULES.

export type AlertSubjectKind = 'GRANT' | 'DOCUMENT' | 'SF425' | 'APPLICATION' | 'RECIPIENT';

// One alert found by a rule: the subject it is on and, when known, the grant (FAIN) it belongs to.
export interface AlertCandidate {
  subjectKey: string;
  grantFain: string | null;
}

export interface AlertRule {
  code: string;
  name: string;
  subjectKind: AlertSubjectKind;
  // AB#ST-018, BR-ALR-10: a superseded rule is kept in the list but is not calculated, because another rule raises the
  // same alert (so the same missing role never gives two alerts). The run does not calculate it, so it does not clear or
  // re-create its stored alerts (AB#P-06, criterion 7).
  superseded?: boolean;
  // The refresh time is passed in so that date-based rules (active assignments, BR-ASG-01) use the run's day.
  evaluate(db: DatabaseSync, now?: Date): AlertCandidate[];
}

interface FainRow {
  fain: string;
}

interface RecipientRow {
  recipient: string;
}

function selectAll<T>(db: DatabaseSync, sql: string): T[] {
  return db.prepare(sql).all() as unknown as T[];
}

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
function missingRoleRule(code: string, name: string, role: string): AlertRule {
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

interface CarryoverBudgetRow {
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
function isoDay(value: unknown): string {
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
const grantDocumentKey = (grantId: number, documentNumber: string): string => JSON.stringify([grantId, documentNumber.trim()]);

// AB#ST-019, criterion 1 (BR-ALR-20): Carryover Available. The grant is not CLOSED, discretionary and its current budget
// ends before the grant end date (the current budget is the document budget with the latest start). The current budget end
// must not fall in the grant's final year (the year up to the grant end date, i.e. after the grant end date minus one year).
// At least one earlier document number (its minimum budget start is before the current budget start) must have Remaining > 0
// on its active PMS lines.
// Assumptions: the grant end date is grant_record.project_period_end; a grant is discretionary when its stored funding_type
// is DISCRETIONARY (a grant with no stored funding type is not discretionary, so it gets no alert); the Remaining rule is
// BR-GEN-03 (remainingAmount) on the active document lines.
function carryoverAvailableCandidates(db: DatabaseSync): AlertCandidate[] {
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

const DAY_MS = 24 * 60 * 60 * 1000;

// The due date and today as UTC day starts, for an unsubmitted SF-425 report with a valid due date; null otherwise.
// Dates are yyyy-mm-dd days; today is the Eastern day of the run.
function unsubmittedSf425Days(submitDate: unknown, dueDate: unknown, today: string): { dueMs: number; todayMs: number } | null {
  if (typeof submitDate === 'string' && submitDate.trim() !== '') return null;
  if (submitDate !== null && submitDate !== undefined && typeof submitDate !== 'string') return null;
  const due = isoDay(dueDate);
  const todayDay = isoDay(today);
  if (due === '' || todayDay === '') return null;
  return { dueMs: Date.parse(`${due}T00:00:00Z`), todayMs: Date.parse(`${todayDay}T00:00:00Z`) };
}

// AB#ST-021, BR-ALR-30 (criteria 1-2): SF-425 Delinquent. The report has no submit date, its due date is present, the due
// date is on or before today and after today minus 14 days (a due date of exactly today minus 14 days is not delinquent;
// from then on the report is SF-425 Delinquent 14+ Days, see isSf425Delinquent14Days).
export function isSf425Delinquent(submitDate: unknown, dueDate: unknown, today: string): boolean {
  const d = unsubmittedSf425Days(submitDate, dueDate, today);
  return d !== null && d.dueMs <= d.todayMs && d.dueMs > d.todayMs - 14 * DAY_MS;
}

// AB#ST-022, BR-ALR-31 (criteria 1-2): SF-425 Delinquent 14+ Days. The report has no submit date and its due date is
// present and on or before today minus 14 days (a due date of exactly today minus 14 days is delinquent).
export function isSf425Delinquent14Days(submitDate: unknown, dueDate: unknown, today: string): boolean {
  const d = unsubmittedSf425Days(submitDate, dueDate, today);
  return d !== null && d.dueMs <= d.todayMs - 14 * DAY_MS;
}

export interface Sf425ReportRow {
  documentNumber: string;
  grantFain: string | null;
  submitDate: string | null;
  dueDate: string | null;
}

export interface Sf425ReviewRow extends Sf425ReportRow {
  agencyReviewDate: string | null;
  status: string | null;
}

// AB#ST-023, BR-ALR-32: the HQ decision statuses that end the SF-425 Review alert.
const SF425_HQ_DECIDED_STATUSES: readonly string[] = ['HQ APPROVED', 'HQ REJECTED'];

// AB#ST-023, BR-ALR-32 (criteria 1-2): SF-425 Review. The report is submitted (submit date present and a real day, on or
// before today and after today minus 14 days), has a due date, has no agency review date and its status is not HQ APPROVED
// or HQ REJECTED. Dates are yyyy-mm-dd days; today is the Eastern day of the run.
// Assumptions: a due or submit date that is not a real calendar day counts as absent; an agency review date counts as
// present when it is a non-empty string; status is compared after trimming and upper-casing.
// The Review conditions that do not depend on the submit date: no agency review date and no HQ decision status.
function sf425ReviewOpen(agencyReviewDate: unknown, status: unknown): boolean {
  if (agencyReviewDate !== null && agencyReviewDate !== undefined) {
    if (typeof agencyReviewDate !== 'string') return false;
    if (agencyReviewDate.trim() !== '') return false;
  }
  const normalizedStatus = typeof status === 'string' ? status.trim().toUpperCase() : '';
  return !SF425_HQ_DECIDED_STATUSES.includes(normalizedStatus);
}

export function isSf425Review(
  submitDate: unknown,
  dueDate: unknown,
  agencyReviewDate: unknown,
  status: unknown,
  today: string
): boolean {
  if (!sf425ReviewOpen(agencyReviewDate, status)) return false;
  const submit = isoDay(submitDate);
  const due = isoDay(dueDate);
  const todayDay = isoDay(today);
  if (submit === '' || due === '' || todayDay === '') return false;
  const submitMs = Date.parse(`${submit}T00:00:00Z`);
  const todayMs = Date.parse(`${todayDay}T00:00:00Z`);
  return submitMs <= todayMs && submitMs > todayMs - 14 * DAY_MS;
}

// AB#ST-023, criterion 1: one SF-425 Review candidate per document number (a document number can sit on several grants).
export function sf425ReviewCandidates(rows: readonly Sf425ReviewRow[], today: string): AlertCandidate[] {
  const out = new Map<string, AlertCandidate>();
  for (const r of rows) {
    const doc = String(r.documentNumber ?? '').trim();
    if (doc === '' || out.has(doc)) continue;
    if (!isSf425Review(r.submitDate, r.dueDate, r.agencyReviewDate, r.status, today)) continue;
    out.set(doc, { subjectKey: doc, grantFain: null });
  }
  return [...out.values()];
}

// AB#ST-024, BR-ALR-33 (criteria 1-2): SF-425 Review 14+ Days. The report meets the SF-425 Review conditions (has a due date,
// no agency review date, status not HQ APPROVED or HQ REJECTED) and its submit date is on or before today minus 14 days.
// Dates are yyyy-mm-dd days; today is the Eastern day of the run.
// Assumption: "as Review" means the Review conditions of BR-ALR-32 without its 14-day submit window, which the 14+ rule replaces.
export function isSf425Review14Days(
  submitDate: unknown,
  dueDate: unknown,
  agencyReviewDate: unknown,
  status: unknown,
  today: string
): boolean {
  if (!sf425ReviewOpen(agencyReviewDate, status)) return false;
  const submit = isoDay(submitDate);
  const due = isoDay(dueDate);
  const todayDay = isoDay(today);
  if (submit === '' || due === '' || todayDay === '') return false;
  const submitMs = Date.parse(`${submit}T00:00:00Z`);
  const todayMs = Date.parse(`${todayDay}T00:00:00Z`);
  return submitMs <= todayMs - 14 * DAY_MS;
}

// AB#ST-024, criterion 1: one SF-425 Review 14+ Days candidate per document number.
export function sf425Review14Candidates(rows: readonly Sf425ReviewRow[], today: string): AlertCandidate[] {
  const out = new Map<string, AlertCandidate>();
  for (const r of rows) {
    const doc = String(r.documentNumber ?? '').trim();
    if (doc === '' || out.has(doc)) continue;
    if (!isSf425Review14Days(r.submitDate, r.dueDate, r.agencyReviewDate, r.status, today)) continue;
    out.set(doc, { subjectKey: doc, grantFain: null });
  }
  return [...out.values()];
}

// AB#ST-021, criterion 1: one SF-425 Delinquent candidate per document number (a document number can sit on several grants).
export function sf425DelinquentCandidates(
  rows: readonly Sf425ReportRow[],
  today: string,
  isDelinquent: (submitDate: unknown, dueDate: unknown, today: string) => boolean = isSf425Delinquent
): AlertCandidate[] {
  const out = new Map<string, AlertCandidate>();
  for (const r of rows) {
    const doc = String(r.documentNumber ?? '').trim();
    if (doc === '' || out.has(doc)) continue;
    if (!isDelinquent(r.submitDate, r.dueDate, today)) continue;
    out.set(doc, { subjectKey: doc, grantFain: null });
  }
  return [...out.values()];
}

// AB#ST-022, criterion 1: one SF-425 Delinquent 14+ Days candidate per document number.
export function sf425Delinquent14Candidates(rows: readonly Sf425ReportRow[], today: string): AlertCandidate[] {
  return sf425DelinquentCandidates(rows, today, isSf425Delinquent14Days);
}

// The SF-425 reports with the fields the Delinquent rules read.
function selectSf425ReportRows(db: DatabaseSync): Sf425ReportRow[] {
  return selectAll<Sf425ReportRow>(
    db,
    `SELECT r.document_number AS documentNumber, g.fain AS grantFain, r.submit_date AS submitDate, r.due_date AS dueDate
     FROM grant_sf425_report r JOIN grant_record g ON g.id = r.grant_id
     ORDER BY r.document_number`
  );
}

// AB#ST-023, AB#ST-024: the SF-425 reports with the fields the Review rules read.
function selectSf425ReviewRows(db: DatabaseSync): Sf425ReviewRow[] {
  return selectAll<Sf425ReviewRow>(
    db,
    `SELECT r.document_number AS documentNumber, g.fain AS grantFain, r.submit_date AS submitDate,
            r.due_date AS dueDate, r.agency_review_date AS agencyReviewDate, r.status AS status
     FROM grant_sf425_report r JOIN grant_record g ON g.id = r.grant_id
     ORDER BY r.document_number`
  );
}

// AB#ST-025, BR-ALR-44 (criteria 1-2): PAA Active 45+ Days. A Post-Award Amendment that is not complete, on a grant that is not
// CLOSED, whose days since Date Received (Eastern day of the run) are 45 or more and less than 365. A stored date that is not
// a real calendar day gives no alert.
// Assumption: "complete" is the status "Complete" or "Completed" (any letter case), as in amendmentAlerts.ts.
const PAA_COMPLETE_STATUSES: readonly string[] = ['complete', 'completed'];
const PAA_ACTIVE_MIN_DAYS = 45;
const PAA_ACTIVE_MAX_DAYS = 365;

interface PaaActiveRow {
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
interface PaaPastEndRow {
  applicationNumber: string;
  fain: string;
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

interface NccApplicationRow {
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
function wholeDaysBetween(fromDay: string, toDay: string): number {
  return Math.round((Date.parse(`${toDay}T00:00:00Z`) - Date.parse(`${fromDay}T00:00:00Z`)) / (24 * 60 * 60 * 1000));
}

// The current budget per grant: the budget with the latest start (the first one kept when starts tie).
function currentBudgetByGrant(budgets: readonly CarryoverBudgetRow[]): Map<number, CarryoverBudgetRow> {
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
export interface PaaOpenRow extends PaaActiveRow, PaaPastEndRow {}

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

// AB#ST-032, criterion 1 (BR-ALR-50): UEI Exp 120 Days. A recipient whose UEI expiration is more than 60 and at most 120 days
// after today (Eastern day of the run) raises the alert on every grant of that recipient.
// Assumptions: the UEI is the grant's stored uei with a real uei_expiration_date; a recipient is alerted when any of its grants
// has its UEI in the window; the alert is on every grant of the recipient, CLOSED grants included.
const UEI_EXP_120_MIN_DAYS_EXCLUSIVE = 60;
const UEI_EXP_120_MAX_DAYS = 120;

interface UeiGrantRow {
  fain: string;
  recipient: string | null;
  uei: string | null;
  expiration: string | null;
}

// The recipients with a UEI whose expiration is more than minDaysExclusive and at most maxDays after today, with every grant of
// those recipients as a candidate (one per grant FAIN).
function ueiExpWindowCandidates(
  rows: readonly UeiGrantRow[],
  today: string,
  minDaysExclusive: number,
  maxDays: number
): AlertCandidate[] {
  const todayDay = isoDay(today);
  if (todayDay === '') return [];
  const alertedRecipients = new Set<string>();
  for (const r of rows) {
    const recipient = String(r.recipient ?? '').trim();
    if (recipient === '' || String(r.uei ?? '').trim() === '') continue;
    const expiration = isoDay(r.expiration);
    if (expiration === '') continue;
    const days = wholeDaysBetween(todayDay, expiration);
    if (days > minDaysExclusive && days <= maxDays) alertedRecipients.add(recipient);
  }
  const out = new Map<string, AlertCandidate>();
  for (const r of rows) {
    const recipient = String(r.recipient ?? '').trim();
    const fain = String(r.fain ?? '').trim();
    if (fain === '' || out.has(fain) || !alertedRecipients.has(recipient)) continue;
    out.set(fain, { subjectKey: fain, grantFain: fain });
  }
  return [...out.values()];
}

export function ueiExp120Candidates(rows: readonly UeiGrantRow[], today: string): AlertCandidate[] {
  return ueiExpWindowCandidates(rows, today, UEI_EXP_120_MIN_DAYS_EXCLUSIVE, UEI_EXP_120_MAX_DAYS);
}

// AB#ST-033, criterion 1 (BR-ALR-51): UEI Exp 60 Days. A recipient whose UEI expiration is more than 30 and at most 60 days after
// today (Eastern day of the run) raises the alert on every grant of that recipient. Same assumptions as UEI Exp 120 Days.
const UEI_EXP_60_MIN_DAYS_EXCLUSIVE = 30;
const UEI_EXP_60_MAX_DAYS = 60;

export function ueiExp60Candidates(rows: readonly UeiGrantRow[], today: string): AlertCandidate[] {
  return ueiExpWindowCandidates(rows, today, UEI_EXP_60_MIN_DAYS_EXCLUSIVE, UEI_EXP_60_MAX_DAYS);
}

// AB#ST-034, criterion 1 (BR-ALR-52): UEI Exp 30 Days. A recipient whose UEI expiration is more than 0 and at most 30 days after
// today (Eastern day of the run) raises the alert on every grant of that recipient. Same assumptions as UEI Exp 120 Days.
const UEI_EXP_30_MIN_DAYS_EXCLUSIVE = 0;
const UEI_EXP_30_MAX_DAYS = 30;

export function ueiExp30Candidates(rows: readonly UeiGrantRow[], today: string): AlertCandidate[] {
  return ueiExpWindowCandidates(rows, today, UEI_EXP_30_MIN_DAYS_EXCLUSIVE, UEI_EXP_30_MAX_DAYS);
}

// AB#ST-035, criterion 1 (BR-ALR-53): UEI Expired. A recipient whose UEI expiration is 0 or fewer days after today (Eastern day of
// the run), i.e. the expiration is today or earlier, raises the alert on every grant of that recipient. Same assumptions as UEI Exp 120 Days.
const UEI_EXPIRED_MAX_DAYS = 0;

export function ueiExpiredCandidates(rows: readonly UeiGrantRow[], today: string): AlertCandidate[] {
  // No lower bound: any expiration on or before today counts as expired.
  return ueiExpWindowCandidates(rows, today, -Infinity, UEI_EXPIRED_MAX_DAYS);
}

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

// AB#P-06, FR-ALR-01, BR-ALR-50 to 53 (criteria 1-4): the UEI alert names. The UEI report (recipientAlerts.ts) uses the same
// boundaries: expired before today, and 0 to 30 days from today.
export const UEI_EXPIRED_ALERT = 'UEI Expired';
export const UEI_EXPIRING_30_ALERT = 'UEI Expiring in 30 Days';
export const UEI_REGISTRATION_MISSING_ALERT = 'UEI Registration Missing';

// AB#P-06, criteria 1, 2 and 4: the UEI alert from the UEI's expiry date (a valid yyyy-mm-dd day), on today's day (yyyy-mm-dd).
// undefined expiry = no registration record, so UEI Registration Missing. The expiry day itself is not expired (days = 0 is
// Expiring in 30 Days). Returns null when the UEI is not alerted (more than 30 days away).
export function ueiAlertForExpiry(expiry: string | undefined, todayDay: string): string | null {
  if (expiry === undefined) return UEI_REGISTRATION_MISSING_ALERT;
  const days = wholeDaysBetween(todayDay, expiry);
  if (days < 0) return UEI_EXPIRED_ALERT;
  if (days <= 30) return UEI_EXPIRING_30_ALERT;
  return null;
}

// AB#P-06, criteria 1-4: the candidates of one UEI alert, one per active grant (not CLOSED) that holds a UEI. The registration
// record of a UEI is the latest valid expiry date on any grant holding that UEI, so every active grant with the UEI gets the
// same alert. Filters run in SQL, and the UEI expiry dates are read once per distinct UEI.
// Assumptions: the UEI is compared trimmed; a grant with no UEI gets no UEI alert.
// AB#P-06, criteria 5 and 8 (performance): the grouping of the UEI registration (latest valid expiry per UEI, over every grant that
// holds it) and the active-grant selection run in SQL. Only the grants that can carry one of the three UEI alerts are read: the
// grants with no registration record, and the grants whose expiry is at most 30 days after today (expired ones included).
// The classification is ueiAlertForExpiry, the rule the UEI report (recipientAlerts.ts) uses too.
function ueiGrantCandidates(db: DatabaseSync, now: Date, alert: string): AlertCandidate[] {
  const todayDay = isoDay(zonedDate(now));
  if (todayDay === '') return [];
  const rows = db
    .prepare(
      `SELECT g.fain AS fain, u.expiration AS expiration
       FROM grant_record g
       LEFT JOIN (
         SELECT TRIM(uei) AS uei, MAX(TRIM(uei_expiration_date)) AS expiration FROM grant_record
         WHERE TRIM(COALESCE(uei, '')) <> '' AND date(TRIM(uei_expiration_date)) = TRIM(uei_expiration_date)
         GROUP BY TRIM(uei)
       ) u ON u.uei = TRIM(g.uei)
       WHERE TRIM(COALESCE(g.uei, '')) <> '' AND UPPER(TRIM(COALESCE(g.status, ''))) NOT IN ('CLOSED', 'C')
         AND (u.expiration IS NULL OR julianday(u.expiration) <= julianday(?) + 30)
       ORDER BY g.fain`
    )
    .all(todayDay) as unknown as { fain: string; expiration: string | null }[];
  const out = new Map<string, AlertCandidate>();
  for (const r of rows) {
    const fain = String(r.fain ?? '').trim();
    if (fain === '' || out.has(fain)) continue;
    const expiration = r.expiration === null || r.expiration === undefined ? undefined : String(r.expiration);
    if (ueiAlertForExpiry(expiration, todayDay) !== alert) continue;
    out.set(fain, { subjectKey: fain, grantFain: fain });
  }
  return [...out.values()];
}

// AB#P-06, criterion 6 (BR-ALR-21 to 23, 40 to 43): the drawdown and closeout alert names (the same names as drawdownAlerts.ts
// and closeoutAlerts.ts, except the Past Due name, which is the catalogue name).
export const NO_DRAWDOWN_90_ALERT = 'No Drawdown 90 Days';
export const NO_DRAWDOWN_120_ALERT = 'No Drawdown 120 Days';
export const NO_DRAWDOWN_180_ALERT = 'No Drawdown 180+ Days';
export const FULL_DRAWDOWN_120_ALERT = 'Full Drawdown 120 Days';
export const CLOSEOUT_READY_RULE_ALERT = 'Closeout Ready';
export const CLOSEOUT_PERIOD_RULE_ALERT = 'Closeout Period';
export const CLOSEOUT_PAST_DUE_RULE_ALERT = 'Closeout Past Due';

// Assumptions (the rule text of BR-ALR-21 to 23 and 40 to 43 is not in the repository): days are whole days from the first budget
// start of the document number (drawdown) or from the grant end date (closeout), counted to the Eastern day of the run.
// No Drawdown 90 Days: no disbursement and 90 to 119 days; No Drawdown 120 Days: no disbursement and 120 to 179 days;
// No Drawdown 180+ Days: no disbursement and 180 or more days. Full Drawdown 120 Days: disbursed, fully drawn (no remaining
// amount) and within 120 days. Closeout Ready: 0 to 89 days after the grant end date; Closeout Period: 90 to 120 days after it;
// Closeout Past Due: more than 120 days after it. Closeout needs an eligible grant: not CLOSED, no CLOSED document number and
// every SF-425 report submitted (a submit date).
const CLOSEOUT_READY_MAX_DAYS = 89;
const CLOSEOUT_PERIOD_MAX_DAYS = 120;
const NO_DRAWDOWN_90_MIN_DAYS = 90;
const NO_DRAWDOWN_120_MIN_DAYS = 120;
const NO_DRAWDOWN_180_MIN_DAYS = 180;
const FULL_DRAWDOWN_MAX_DAYS = 120;

// One grant and document number (summed over its active PMS lines) with its days since the first budget start.
interface DocumentDrawdownRow {
  grantId: number;
  fain: string;
  documentNumber: string;
  authorized: number | null;
  disbursed: number | null;
  expired: number | null;
  days: number | null;
}

// AB#P-06, criterion 6 and criterion 8 (performance): the SQL window of each drawdown alert. It is a superset of the exact rule
// (documentDrawdownAlert, which still decides the alert in code), so only the document rows of that alert are read.
const DRAWDOWN_SQL_WINDOW: Readonly<Record<string, string>> = {
  [NO_DRAWDOWN_90_ALERT]: 'disbursed <= 0 AND days >= 90 AND days < 120',
  [NO_DRAWDOWN_120_ALERT]: 'disbursed <= 0 AND days >= 120 AND days < 180',
  [NO_DRAWDOWN_180_ALERT]: 'disbursed <= 0 AND days >= 180',
  [FULL_DRAWDOWN_120_ALERT]: 'disbursed > 0 AND days >= 0 AND days <= 120 AND authorized > 0 AND authorized - disbursed - expired < 0.01',
};

// The drawdown alert of one document number from its days since the first budget start, its disbursed amount and its remaining amount.
function documentDrawdownAlert(days: number, authorized: number, disbursed: number, remaining: number): string | null {
  if (disbursed <= 0) {
    if (days >= NO_DRAWDOWN_180_MIN_DAYS) return NO_DRAWDOWN_180_ALERT;
    if (days >= NO_DRAWDOWN_120_MIN_DAYS) return NO_DRAWDOWN_120_ALERT;
    if (days >= NO_DRAWDOWN_90_MIN_DAYS) return NO_DRAWDOWN_90_ALERT;
    return null;
  }
  if (days <= FULL_DRAWDOWN_MAX_DAYS && authorized > 0 && remaining <= 0) return FULL_DRAWDOWN_120_ALERT;
  return null;
}

// AB#P-06, criteria 6 and 8 (BR-ALR-21 to 23, 40 to 43): the candidates of one drawdown alert, one per grant and document number.
// The document rows are summed per grant and document number in SQL, and only the rows that can carry
// this alert (DRAWDOWN_SQL_WINDOW) are read. The days are whole days from the document's first budget start (a budget start
// that is not a real day gives no days, so no alert) to the Eastern day of the run. Only active grants (not CLOSED) and active
// document lines (not CLOSED) are read.
// Assumption: the stored subject key is "<FAIN> <document number>", so one grant and document pair has its own alert and the
// same document number on another grant does not collide (criterion 8: the grant FAIN is kept with the document number).
function drawdownCandidates(db: DatabaseSync, now: Date, alert: string): AlertCandidate[] {
  const todayDay = isoDay(zonedDate(now));
  const sqlWindow = DRAWDOWN_SQL_WINDOW[alert];
  if (todayDay === '' || sqlWindow === undefined) return [];
  // The days are computed in the inner query (today is the only bound value); the window only names the inner columns.
  const rows = db
    .prepare(
      `SELECT grantId, fain, documentNumber, authorized, disbursed, expired, days FROM (
         SELECT f.grant_id AS grantId, g.fain AS fain, TRIM(f.document_number) AS documentNumber,
                SUM(f.authorized) AS authorized, SUM(f.disbursed) AS disbursed, SUM(COALESCE(f.expired, 0)) AS expired,
                ROUND(julianday(?) - julianday(s.firstStart)) AS days
         FROM grant_pms_fco_line f
         JOIN grant_record g ON g.id = f.grant_id
         JOIN (
           SELECT b.grant_id AS grant_id, TRIM(b.document_number) AS doc, MIN(SUBSTR(TRIM(b.budget_start), 1, 10)) AS firstStart
           FROM grant_document_budget b JOIN grant_record gb ON gb.id = b.grant_id
           WHERE TRIM(b.document_number) <> '' AND UPPER(TRIM(COALESCE(gb.status, ''))) NOT IN ('CLOSED', 'C')
           GROUP BY b.grant_id, TRIM(b.document_number)
         ) s ON s.grant_id = f.grant_id AND s.doc = TRIM(f.document_number)
         WHERE TRIM(f.document_number) <> '' AND UPPER(TRIM(COALESCE(g.status, ''))) NOT IN ('CLOSED', 'C')
           AND UPPER(TRIM(COALESCE(f.document_status, ''))) <> 'CLOSED'
         GROUP BY f.grant_id, g.fain, TRIM(f.document_number), s.firstStart
       )
       WHERE ${sqlWindow}
       ORDER BY fain, documentNumber`
    )
    .all(todayDay) as unknown as DocumentDrawdownRow[];
  const out = new Map<string, AlertCandidate>();
  for (const l of rows) {
    const doc = String(l.documentNumber ?? '').trim();
    const fain = String(l.fain ?? '').trim();
    if (doc === '' || fain === '' || l.days === null || l.days === undefined) continue;
    // AB#P-06, criterion 8: a document number can sit on several grants, so each grant and document pair is its own candidate
    // (the subject is the grant FAIN with the document number), and each keeps its own FAIN.
    const pairKey = grantDocumentKey(Number(l.grantId), doc);
    if (out.has(pairKey)) continue;
    const days = Math.round(Number(l.days));
    if (days < 0) continue;
    const authorized = Number(l.authorized ?? 0);
    const disbursed = Number(l.disbursed ?? 0);
    const remaining = remainingAmount(authorized, disbursed, Number(l.expired ?? 0));
    if (documentDrawdownAlert(days, authorized, disbursed, remaining) !== alert) continue;
    out.set(pairKey, { subjectKey: `${fain} ${doc}`, grantFain: fain });
  }
  return [...out.values()];
}

interface CloseoutGrantRow {
  fain: string;
  projectEnd: string | null;
}

// AB#P-06, criterion 6 (BR-ALR-21 to 23, 40 to 43): the candidates of one closeout alert, one per eligible grant (see the
// assumptions above). Eligibility is filtered in SQL.
function closeoutCandidates(db: DatabaseSync, now: Date, alert: string): AlertCandidate[] {
  const todayDay = isoDay(zonedDate(now));
  if (todayDay === '') return [];
  const out: AlertCandidate[] = [];
  for (const g of selectAll<CloseoutGrantRow>(
    db,
    `SELECT g.fain AS fain, g.project_period_end AS projectEnd FROM grant_record g
     WHERE UPPER(TRIM(COALESCE(g.status, ''))) NOT IN ('CLOSED', 'C')
       AND NOT EXISTS (
         SELECT 1 FROM grant_pms_fco_line f
         WHERE f.grant_id = g.id AND UPPER(TRIM(COALESCE(f.document_status, ''))) = 'CLOSED'
       )
       AND NOT EXISTS (
         SELECT 1 FROM grant_sf425_report r
         WHERE r.grant_id = g.id AND TRIM(COALESCE(r.submit_date, '')) = ''
       )
     ORDER BY g.fain`
  )) {
    const fain = String(g.fain ?? '').trim();
    const end = isoDay(g.projectEnd);
    if (fain === '' || end === '') continue;
    const daysSinceEnd = wholeDaysBetween(end, todayDay);
    let rule: string | null = null;
    if (daysSinceEnd >= 0 && daysSinceEnd <= CLOSEOUT_READY_MAX_DAYS) rule = CLOSEOUT_READY_RULE_ALERT;
    else if (daysSinceEnd > CLOSEOUT_READY_MAX_DAYS && daysSinceEnd <= CLOSEOUT_PERIOD_MAX_DAYS) rule = CLOSEOUT_PERIOD_RULE_ALERT;
    else if (daysSinceEnd > CLOSEOUT_PERIOD_MAX_DAYS) rule = CLOSEOUT_PAST_DUE_RULE_ALERT;
    if (rule !== alert) continue;
    out.push({ subjectKey: fain, grantFain: fain });
  }
  return out;
}

// AB#ST-012, criterion 1: the rules recalculated on every run (demo rules, see the note above).
export const ALERT_RULES: readonly AlertRule[] = [
  {
    code: 'CLOSED_GRANT',
    name: 'Closed Grant',
    subjectKind: 'GRANT',
    evaluate: (db) =>
      // AB#ST-017, criterion 3: a closed grant is stored as CLOSED or as the PMS code C (same rule as contactStore.ts).
      selectAll<FainRow>(db, "SELECT fain AS fain FROM grant_record WHERE UPPER(TRIM(status)) IN ('CLOSED', 'C') ORDER BY fain").map((r) => ({
        subjectKey: r.fain,
        grantFain: r.fain,
      })),
  },
  {
    code: 'ACTIVE_GRANT_NO_GMS',
    name: 'Active Grant Without GMS',
    subjectKind: 'GRANT',
    // AB#ST-018, BR-ALR-10: superseded by NO_GMS, which covers every grant that is not CLOSED (including ACTIVE ones).
    superseded: true,
    evaluate: (db) =>
      selectAll<FainRow>(
        db,
        `SELECT g.fain AS fain FROM grant_record g
         WHERE g.status = 'ACTIVE'
           AND NOT EXISTS (
             SELECT 1 FROM grant_assignment a
             WHERE a.grant_id = g.id AND a.role = 'GMS' AND TRIM(COALESCE(a.name, '')) <> ''
           )
         ORDER BY g.fain`
      ).map((r) => ({ subjectKey: r.fain, grantFain: r.fain })),
  },
  // AB#ST-018, BR-ALR-10: one alert per missing assignment role (No GMS / No GMO / No PO / No PAO) on a grant that is not CLOSED.
  missingRoleRule('NO_GMS', 'No GMS', 'GMS'),
  missingRoleRule('NO_GMO', 'No GMO', 'GMO'),
  missingRoleRule('NO_PO', 'No PO', 'PO'),
  missingRoleRule('NO_PAO', 'No PAO', 'PAO'),
  {
    code: 'RECIPIENT_CLOSED_GRANT',
    name: 'Recipient With Closed Grant',
    subjectKind: 'RECIPIENT',
    evaluate: (db) =>
      selectAll<RecipientRow>(
        db,
        "SELECT recipient AS recipient FROM grant_record WHERE UPPER(TRIM(status)) IN ('CLOSED', 'C') AND recipient IS NOT NULL GROUP BY recipient ORDER BY recipient"
      ).map((r) => ({ subjectKey: r.recipient, grantFain: null })),
  },
  // AB#ST-012, criterion 1: document number alert. A document number can sit on several grants (BR-GEN-12), so the
  // candidate has no single grant.
  {
    code: 'DOCUMENT_CLOSED',
    name: 'Closed Document Number',
    subjectKind: 'DOCUMENT',
    evaluate: (db) =>
      selectAll<{ documentNumber: string }>(
        db,
        `SELECT document_number AS documentNumber FROM grant_pms_fco_line
         WHERE document_status = 'CLOSED' AND TRIM(document_number) <> ''
         GROUP BY document_number ORDER BY document_number`
      ).map((r) => ({ subjectKey: r.documentNumber, grantFain: null })),
  },
  // AB#ST-012, criterion 1: SF-425 report alert, one report per grant and fiscal year with an open PMS line.
  // AB#ST-017, criterion 3: no alert is raised on a CLOSED grant (only CLOSED_GRANT itself is an exception).
  {
    code: 'SF425_OPEN',
    name: 'Open SF-425 Report',
    subjectKind: 'SF425',
    evaluate: (db) =>
      selectAll<{ fain: string; fy: string }>(
        db,
        `SELECT g.fain AS fain, f.fy AS fy FROM grant_pms_fco_line f
         JOIN grant_record g ON g.id = f.grant_id
         WHERE f.document_status = 'OPEN' AND TRIM(f.fy) <> '' AND UPPER(TRIM(COALESCE(g.status, ''))) NOT IN ('CLOSED', 'C')
         GROUP BY g.fain, f.fy ORDER BY g.fain, f.fy`
      ).map((r) => ({ subjectKey: `${r.fain} FY${r.fy}`, grantFain: r.fain })),
  },
  // AB#ST-031, criterion 1 (BR-ALR-50a): PAA Open on an open Post-Award Amendment that has none of the other PAA alerts
  // (see paaOpenCandidates). Stored on the application number. Applications on a CLOSED grant do not raise it (AB#ST-017, criterion 3).
  {
    code: 'PAA_OPEN',
    name: 'PAA Open',
    subjectKind: 'APPLICATION',
    evaluate: (db, now = new Date()) =>
      paaOpenCandidates(
        selectAll<PaaOpenRow>(
          db,
          `SELECT p.application_number AS applicationNumber, g.fain AS fain, p.date_received AS dateReceived, p.status AS status,
                  g.status AS grantStatus, g.project_period_end AS projectEnd
           FROM grant_paa p JOIN grant_record g ON g.id = p.grant_id
           ORDER BY p.application_number`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-031, criterion 1 (BR-ALR-50a): NCC Open on an open Non-Competing Continuation that has none of the other NCC alerts
  // (see nccOpenCandidates). Stored on the application number.
  {
    code: 'NCC_OPEN',
    name: 'NCC Open',
    subjectKind: 'APPLICATION',
    evaluate: (db, now = new Date()) =>
      nccOpenCandidates(
        selectAll<NccOpenRow>(
          db,
          `SELECT n.application_number AS applicationNumber, n.grant_id AS grantId, g.fain AS fain, n.status AS status,
                  g.status AS grantStatus, g.project_period_end AS projectEnd
           FROM grant_ncc n JOIN grant_record g ON g.id = n.grant_id
           WHERE TRIM(n.application_number) <> ''
           ORDER BY n.application_number`
        ),
        selectAll<CarryoverBudgetRow>(
          db,
          `SELECT grant_id AS grantId, document_number AS documentNumber, budget_start AS budgetStart, budget_end AS budgetEnd
           FROM grant_document_budget WHERE TRIM(document_number) <> '' ORDER BY id`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-025, criteria 1-2 (BR-ALR-44): PAA Active 45+ Days on a Post-Award Amendment (see paaActive45Candidates). The alert is
  // stored on the application number, so the Amendments report shows it with the amendment's alerts.
  {
    code: 'PAA_ACTIVE_45',
    name: 'Active 45+ Days',
    subjectKind: 'APPLICATION',
    evaluate: (db, now = new Date()) =>
      paaActive45Candidates(
        selectAll<PaaActiveRow>(
          db,
          `SELECT p.application_number AS applicationNumber, g.fain AS fain, p.date_received AS dateReceived, p.status AS status
           FROM grant_paa p JOIN grant_record g ON g.id = p.grant_id
           WHERE UPPER(TRIM(COALESCE(g.status, ''))) NOT IN ('CLOSED', 'C')
           ORDER BY p.application_number`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-026, criterion 1 (BR-ALR-45): PAA Active 1+ Year on a Post-Award Amendment (see paaActive1YearCandidates). Stored on the
  // application number, like PAA_ACTIVE_45.
  {
    code: 'PAA_ACTIVE_1YR',
    name: 'Active 1+ Year',
    subjectKind: 'APPLICATION',
    evaluate: (db, now = new Date()) =>
      paaActive1YearCandidates(
        selectAll<PaaActiveRow>(
          db,
          `SELECT p.application_number AS applicationNumber, g.fain AS fain, p.date_received AS dateReceived, p.status AS status
           FROM grant_paa p JOIN grant_record g ON g.id = p.grant_id
           WHERE UPPER(TRIM(COALESCE(g.status, ''))) NOT IN ('CLOSED', 'C')
           ORDER BY p.application_number`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-027, criterion 1 (BR-ALR-46): PAA Past End Date on a Post-Award Amendment (see paaPastEndCandidates). Stored on the
  // application number, like the other PAA rules, so the Amendments report shows it with the amendment's alerts.
  {
    code: 'PAA_PAST_END',
    name: 'Past End Date',
    subjectKind: 'APPLICATION',
    evaluate: (db, now = new Date()) =>
      paaPastEndCandidates(
        selectAll<PaaPastEndRow>(
          db,
          `SELECT p.application_number AS applicationNumber, g.fain AS fain, p.status AS status,
                  g.status AS grantStatus, g.project_period_end AS projectEnd
           FROM grant_paa p JOIN grant_record g ON g.id = p.grant_id
           ORDER BY p.application_number`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-028, criterion 1 (BR-ALR-47): NCC 90 Days Until Close on an NCC (see ncc90DaysCandidates). Stored on the application number.
  {
    code: 'NCC_90_DAYS',
    name: 'NCC 90 Days Until Close',
    subjectKind: 'APPLICATION',
    evaluate: (db, now = new Date()) =>
      ncc90DaysCandidates(
        selectAll<NccApplicationRow>(
          db,
          `SELECT n.application_number AS applicationNumber, n.grant_id AS grantId, g.fain AS fain, n.status AS status,
                  g.project_period_end AS projectEnd
           FROM grant_ncc n JOIN grant_record g ON g.id = n.grant_id
           WHERE TRIM(n.application_number) <> '' AND UPPER(TRIM(COALESCE(g.status, ''))) NOT IN ('CLOSED', 'C')
           ORDER BY n.application_number`
        ),
        selectAll<CarryoverBudgetRow>(
          db,
          `SELECT grant_id AS grantId, document_number AS documentNumber, budget_start AS budgetStart, budget_end AS budgetEnd
           FROM grant_document_budget WHERE TRIM(document_number) <> '' ORDER BY id`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-029, criterion 1 (BR-ALR-48): NCC 30 Days Until Close on an NCC (see ncc30DaysCandidates). Stored on the application number.
  {
    code: 'NCC_30_DAYS',
    name: 'NCC 30 Days Until Close',
    subjectKind: 'APPLICATION',
    evaluate: (db, now = new Date()) =>
      ncc30DaysCandidates(
        selectAll<NccApplicationRow>(
          db,
          `SELECT n.application_number AS applicationNumber, n.grant_id AS grantId, g.fain AS fain, n.status AS status,
                  g.project_period_end AS projectEnd
           FROM grant_ncc n JOIN grant_record g ON g.id = n.grant_id
           WHERE TRIM(n.application_number) <> '' AND UPPER(TRIM(COALESCE(g.status, ''))) NOT IN ('CLOSED', 'C')
           ORDER BY n.application_number`
        ),
        selectAll<CarryoverBudgetRow>(
          db,
          `SELECT grant_id AS grantId, document_number AS documentNumber, budget_start AS budgetStart, budget_end AS budgetEnd
           FROM grant_document_budget WHERE TRIM(document_number) <> '' ORDER BY id`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-030, criterion 1 (BR-ALR-49): NCC Past End Date on an NCC (see nccPastEndCandidates). Stored on the application number.
  // A CLOSED grant is not excluded, as for PAA Past End Date.
  {
    code: 'NCC_PAST_END',
    name: 'NCC Past End Date',
    subjectKind: 'APPLICATION',
    evaluate: (db, now = new Date()) =>
      nccPastEndCandidates(
        selectAll<NccPastEndRow>(
          db,
          `SELECT n.application_number AS applicationNumber, n.grant_id AS grantId, g.fain AS fain, n.status AS status,
                  g.status AS grantStatus, g.project_period_end AS projectEnd
           FROM grant_ncc n JOIN grant_record g ON g.id = n.grant_id
           WHERE TRIM(n.application_number) <> ''
           ORDER BY n.application_number`
        ),
        selectAll<CarryoverBudgetRow>(
          db,
          `SELECT grant_id AS grantId, document_number AS documentNumber, budget_start AS budgetStart, budget_end AS budgetEnd
           FROM grant_document_budget WHERE TRIM(document_number) <> '' ORDER BY id`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-019, criterion 1 (BR-ALR-20): Carryover Available on a grant that qualifies (see carryoverAvailableCandidates).
  {
    code: 'CARRYOVER_AVAILABLE',
    name: 'Carryover Available',
    subjectKind: 'GRANT',
    evaluate: (db) => carryoverAvailableCandidates(db),
  },
  // AB#ST-021, criterion 1 (BR-ALR-30): SF-425 Delinquent on a document number (see isSf425Delinquent).
  // Data gap: grant_sf425_report has no writer in this repository (no SF-425 ingestion source is defined), so this rule
  // raises nothing on a live database until that ingestion is added.
  {
    code: 'SF425_DELINQUENT',
    name: 'SF-425 Delinquent',
    subjectKind: 'DOCUMENT',
    evaluate: (db, now = new Date()) => sf425DelinquentCandidates(selectSf425ReportRows(db), zonedDate(now)),
  },
  // AB#ST-022, criterion 1 (BR-ALR-31): SF-425 Delinquent 14+ Days on a document number (see isSf425Delinquent14Days). Same
  // data gap as SF425_DELINQUENT.
  {
    code: 'SF425_DELINQUENT_14',
    name: 'SF-425 Delinquent 14+ Days',
    subjectKind: 'DOCUMENT',
    evaluate: (db, now = new Date()) => sf425Delinquent14Candidates(selectSf425ReportRows(db), zonedDate(now)),
  },
  // AB#ST-023, criterion 1 (BR-ALR-32): SF-425 Review on a document number (see isSf425Review).
  // Data gap: grant_sf425_report (including agency_review_date and status) has no writer in this repository. No SF-425
  // ingestion contract is defined, so no ingestion is added here; until one writes these fields, this rule raises nothing
  // on a live database. Any ingestion added later must write agency_review_date and status for existing and new reports,
  // so that reviewed or HQ-decided reports are not alerted.
  {
    code: 'SF425_REVIEW',
    name: 'SF-425 Review',
    subjectKind: 'DOCUMENT',
    evaluate: (db, now = new Date()) => sf425ReviewCandidates(selectSf425ReviewRows(db), zonedDate(now)),
  },
  // AB#ST-024, criterion 1 (BR-ALR-33): SF-425 Review 14+ Days on a document number (see isSf425Review14Days). Same data gap
  // as SF425_REVIEW: no ingestion writes grant_sf425_report in this repository.
  {
    code: 'SF425_REVIEW_14',
    name: 'SF-425 Review 14+ Days',
    subjectKind: 'DOCUMENT',
    evaluate: (db, now = new Date()) => sf425Review14Candidates(selectSf425ReviewRows(db), zonedDate(now)),
  },
  // AB#ST-032, criterion 1 (BR-ALR-50): UEI Exp 120 Days, stored on each grant of an alerted recipient (see ueiExp120Candidates).
  {
    code: 'UEI_EXP_120',
    name: 'UEI Exp 120 Days',
    subjectKind: 'GRANT',
    // AB#P-06, BR-ALR-50 to 53: replaced by the UEI rules below; not calculated, so the run leaves its stored alerts untouched.
    superseded: true,
    evaluate: (db, now = new Date()) =>
      ueiExp120Candidates(
        selectAll<UeiGrantRow>(
          db,
          `SELECT g.fain AS fain, g.recipient AS recipient, g.uei AS uei, g.uei_expiration_date AS expiration
           FROM grant_record g
           WHERE g.recipient IS NOT NULL
           ORDER BY g.fain`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-033, criterion 1 (BR-ALR-51): UEI Exp 60 Days, stored on each grant of an alerted recipient (see ueiExp60Candidates).
  {
    code: 'UEI_EXP_60',
    name: 'UEI Exp 60 Days',
    subjectKind: 'GRANT',
    // AB#P-06, BR-ALR-50 to 53: replaced by the UEI rules below; not calculated, so the run leaves its stored alerts untouched.
    superseded: true,
    evaluate: (db, now = new Date()) =>
      ueiExp60Candidates(
        selectAll<UeiGrantRow>(
          db,
          `SELECT g.fain AS fain, g.recipient AS recipient, g.uei AS uei, g.uei_expiration_date AS expiration
           FROM grant_record g
           WHERE g.recipient IS NOT NULL
           ORDER BY g.fain`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-034, criterion 1 (BR-ALR-52): UEI Exp 30 Days, stored on each grant of an alerted recipient (see ueiExp30Candidates).
  {
    code: 'UEI_EXP_30',
    name: 'UEI Exp 30 Days',
    subjectKind: 'GRANT',
    // AB#P-06, BR-ALR-50 to 53: replaced by the UEI rules below; not calculated, so the run leaves its stored alerts untouched.
    superseded: true,
    evaluate: (db, now = new Date()) =>
      ueiExp30Candidates(
        selectAll<UeiGrantRow>(
          db,
          `SELECT g.fain AS fain, g.recipient AS recipient, g.uei AS uei, g.uei_expiration_date AS expiration
           FROM grant_record g
           WHERE g.recipient IS NOT NULL
           ORDER BY g.fain`
        ),
        zonedDate(now)
      ),
  },
  // AB#P-06, criteria 1-4 (BR-ALR-50 to 53): UEI Expired on every active grant whose UEI expiry date is before today (see ueiGrantCandidates).
  {
    code: 'UEI_EXPIRED',
    name: UEI_EXPIRED_ALERT,
    subjectKind: 'GRANT',
    evaluate: (db, now = new Date()) => ueiGrantCandidates(db, now, UEI_EXPIRED_ALERT),
  },
  // AB#P-06, criteria 1-2: UEI Expiring in 30 Days on every active grant whose UEI expires today or within the next 30 days.
  {
    code: 'UEI_EXPIRING_30',
    name: UEI_EXPIRING_30_ALERT,
    subjectKind: 'GRANT',
    evaluate: (db, now = new Date()) => ueiGrantCandidates(db, now, UEI_EXPIRING_30_ALERT),
  },
  // AB#P-06, criterion 4: UEI Registration Missing on every active grant whose UEI has no registration record (no expiry date).
  {
    code: 'UEI_REGISTRATION_MISSING',
    name: UEI_REGISTRATION_MISSING_ALERT,
    subjectKind: 'GRANT',
    evaluate: (db, now = new Date()) => ueiGrantCandidates(db, now, UEI_REGISTRATION_MISSING_ALERT),
  },
  // AB#ST-036, criterion 1 (BR-ALR-60): New Recipient on a recipient whose every active grant is new (see newRecipientCandidates).
  // Stored on the recipient name, like RECIPIENT_CLOSED_GRANT (Recipient Detail and the New Recipient report).
  {
    code: 'NEW_RECIPIENT',
    name: 'New Recipient',
    subjectKind: 'RECIPIENT',
    evaluate: (db, now = new Date()) => newRecipientCandidates(newRecipientGrantRows(db), newRecipientBudgetRows(db), zonedDate(now)),
  },
  // AB#ST-036, criteria 2-3 (BR-ALR-60): the same New Recipient alert stored on each grant of a qualifying recipient, so that
  // Grant Detail, the grant grids and the grant filters show it (see newRecipientGrantCandidates).
  {
    code: 'NEW_RECIPIENT_GRANT',
    name: 'New Recipient',
    subjectKind: 'GRANT',
    evaluate: (db, now = new Date()) => newRecipientGrantCandidates(newRecipientGrantRows(db), newRecipientBudgetRows(db), zonedDate(now)),
  },
  // AB#P-06, criterion 6 (BR-ALR-21 to 23, 40 to 43): drawdown alerts on a document number (see documentDrawdownAlert).
  {
    code: 'NO_DRAWDOWN_90',
    name: NO_DRAWDOWN_90_ALERT,
    subjectKind: 'DOCUMENT',
    evaluate: (db, now = new Date()) => drawdownCandidates(db, now, NO_DRAWDOWN_90_ALERT),
  },
  {
    code: 'NO_DRAWDOWN_120',
    name: NO_DRAWDOWN_120_ALERT,
    subjectKind: 'DOCUMENT',
    evaluate: (db, now = new Date()) => drawdownCandidates(db, now, NO_DRAWDOWN_120_ALERT),
  },
  {
    code: 'NO_DRAWDOWN_180',
    name: NO_DRAWDOWN_180_ALERT,
    subjectKind: 'DOCUMENT',
    evaluate: (db, now = new Date()) => drawdownCandidates(db, now, NO_DRAWDOWN_180_ALERT),
  },
  {
    code: 'FULL_DRAWDOWN_120',
    name: FULL_DRAWDOWN_120_ALERT,
    subjectKind: 'DOCUMENT',
    evaluate: (db, now = new Date()) => drawdownCandidates(db, now, FULL_DRAWDOWN_120_ALERT),
  },
  // AB#P-06, criterion 6 (BR-ALR-21 to 23): closeout alerts on a grant (see closeoutCandidates).
  {
    code: 'CLOSEOUT_READY',
    name: CLOSEOUT_READY_RULE_ALERT,
    subjectKind: 'GRANT',
    evaluate: (db, now = new Date()) => closeoutCandidates(db, now, CLOSEOUT_READY_RULE_ALERT),
  },
  {
    code: 'CLOSEOUT_PERIOD',
    name: CLOSEOUT_PERIOD_RULE_ALERT,
    subjectKind: 'GRANT',
    evaluate: (db, now = new Date()) => closeoutCandidates(db, now, CLOSEOUT_PERIOD_RULE_ALERT),
  },
  {
    code: 'CLOSEOUT_PAST_DUE',
    name: CLOSEOUT_PAST_DUE_RULE_ALERT,
    subjectKind: 'GRANT',
    evaluate: (db, now = new Date()) => closeoutCandidates(db, now, CLOSEOUT_PAST_DUE_RULE_ALERT),
  },
];

// AB#ST-036, BR-ALR-60: the grants with the fields the New Recipient rules read.
function newRecipientGrantRows(db: DatabaseSync): NewRecipientGrantRow[] {
  return selectAll<NewRecipientGrantRow>(
    db,
    `SELECT g.id AS grantId, g.fain AS fain, g.recipient AS recipient, g.status AS status,
            g.project_period_start AS projectStart, g.project_period_end AS projectEnd
     FROM grant_record g
     WHERE TRIM(COALESCE(g.recipient, '')) <> ''
     ORDER BY g.fain`
  );
}

// AB#ST-036, BR-ALR-60: the document budgets (the current budget is picked from them).
function newRecipientBudgetRows(db: DatabaseSync): CarryoverBudgetRow[] {
  return selectAll<CarryoverBudgetRow>(
    db,
    `SELECT grant_id AS grantId, document_number AS documentNumber, budget_start AS budgetStart, budget_end AS budgetEnd
     FROM grant_document_budget WHERE TRIM(document_number) <> '' ORDER BY id`
  );
}

// AB#ST-012, criterion 1: the alert store. GMPA_ALERT holds the active alerts only; a cleared alert is removed from it
// and kept in GMPA_ALERT_EVENT. The unique key gives one row per alert on its subject.
// AB#ST-046, criterion 1 (TR-DAT-08): each GMPA_ALERT row references its type by ALERT_TYPE_ID -> GMPA_ALERT_TYPE.ID. The
// type code (ALERT_TYPE_CODE) is kept alongside it, so existing readers of the code still work.
export function ensureAlertSchema(db: DatabaseSync): void {
  db.exec(`
CREATE TABLE IF NOT EXISTS GMPA_ALERT_TYPE (
  ID INTEGER NULL,
  CODE TEXT PRIMARY KEY,
  NAME TEXT NOT NULL,
  SUBJECT_KIND TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS GMPA_ALERT (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  ALERT_TYPE_ID INTEGER NULL REFERENCES GMPA_ALERT_TYPE (ID),
  ALERT_TYPE_CODE TEXT NOT NULL,
  SUBJECT_KIND TEXT NOT NULL,
  SUBJECT_KEY TEXT NOT NULL,
  GRANT_FAIN TEXT NULL,
  RAISED_AT TEXT NOT NULL,
  UNIQUE (ALERT_TYPE_CODE, SUBJECT_KIND, SUBJECT_KEY)
);
CREATE TABLE IF NOT EXISTS GMPA_ALERT_EVENT (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  ALERT_TYPE_CODE TEXT NOT NULL,
  SUBJECT_KIND TEXT NOT NULL,
  SUBJECT_KEY TEXT NOT NULL,
  GRANT_FAIN TEXT NULL,
  EVENT_TYPE TEXT NOT NULL CHECK (EVENT_TYPE IN ('RAISED', 'CLEARED')),
  EVENT_AT TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS grant_sf425_report (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  grant_id INTEGER NOT NULL,
  document_number TEXT NOT NULL,
  submit_date TEXT NULL,
  due_date TEXT NULL,
  agency_review_date TEXT NULL,
  status TEXT NULL
);
`);
  // AB#ST-023, BR-ALR-32: databases created before the SF-425 Review rule lack the agency review date and status columns.
  const sf425Columns = new Set(selectAll<{ name: string }>(db, 'PRAGMA table_info(grant_sf425_report)').map((c) => c.name));
  if (!sf425Columns.has('agency_review_date')) db.exec('ALTER TABLE grant_sf425_report ADD COLUMN agency_review_date TEXT NULL');
  if (!sf425Columns.has('status')) db.exec('ALTER TABLE grant_sf425_report ADD COLUMN status TEXT NULL');
  // AB#ST-046, criterion 1: databases created before ALERT_TYPE_ID get the ID on the type table (numbered in code order, so each
  // existing type gets a distinct ID) and the reference on the alert table, filled from the type code.
  const typeColumns = new Set(selectAll<{ name: string }>(db, 'PRAGMA table_info(GMPA_ALERT_TYPE)').map((c) => c.name));
  if (!typeColumns.has('ID')) {
    db.exec('ALTER TABLE GMPA_ALERT_TYPE ADD COLUMN ID INTEGER NULL');
    db.exec(
      `UPDATE GMPA_ALERT_TYPE SET ID = (SELECT COUNT(*) FROM GMPA_ALERT_TYPE t2 WHERE t2.CODE <= GMPA_ALERT_TYPE.CODE) WHERE ID IS NULL`
    );
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS UX_GMPA_ALERT_TYPE_ID ON GMPA_ALERT_TYPE (ID)');
  const alertColumns = new Set(selectAll<{ name: string }>(db, 'PRAGMA table_info(GMPA_ALERT)').map((c) => c.name));
  if (!alertColumns.has('ALERT_TYPE_ID')) {
    db.exec('ALTER TABLE GMPA_ALERT ADD COLUMN ALERT_TYPE_ID INTEGER NULL REFERENCES GMPA_ALERT_TYPE (ID)');
    db.exec(
      `UPDATE GMPA_ALERT SET ALERT_TYPE_ID = (SELECT t.ID FROM GMPA_ALERT_TYPE t WHERE t.CODE = GMPA_ALERT.ALERT_TYPE_CODE) WHERE ALERT_TYPE_ID IS NULL`
    );
  }
}

export interface AlertRefreshResult {
  // Alerts raised by this run (new active rows).
  raised: number;
  // Alerts cleared by this run (rows removed from GMPA_ALERT).
  cleared: number;
  // Active alerts after this run.
  active: number;
}

interface Calculated {
  typeCode: string;
  subjectKind: AlertSubjectKind;
  subjectKey: string;
  grantFain: string | null;
}

interface StoredAlert {
  typeCode: string;
  subjectKind: string;
  subjectKey: string;
  grantFain: string | null;
}

function alertKey(typeCode: string, subjectKind: string, subjectKey: string): string {
  return JSON.stringify([typeCode, subjectKind, subjectKey]);
}

// AB#ST-012, criterion 1: recalculates every alert, stores the active ones in GMPA_ALERT and records each raised or
// cleared alert in GMPA_ALERT_EVENT. The whole run is one transaction, so a failure leaves the stored alerts unchanged.
export function refreshNightlyAlerts(
  dbPath: string,
  now: Date = new Date(),
  rules: readonly AlertRule[] = ALERT_RULES
): AlertRefreshResult {
  const db = new DatabaseSync(dbPath);
  try {
    ensureAlertSchema(db);
    // AB#ST-014: the metric tables and the MPA request table (read by the snapshot) must exist before the transaction.
    ensureAlertMetricSchema(db);
    ensureMpaIntakeSchema(db);
    // AB#ST-042, criterion 1: the CALC_ columns of the grant and PMS line tables exist before the transaction.
    calculatedColumnsModule().ensureCalculatedColumnSchema(db);
    const at = now.toISOString();

    // Recalculate every rule first (reads only).
    const current = new Map<string, Calculated>();
    for (const rule of rules) {
      if (rule.superseded) continue;
      for (const c of rule.evaluate(db, now)) {
        const key = alertKey(rule.code, rule.subjectKind, c.subjectKey);
        if (!current.has(key)) {
          current.set(key, {
            typeCode: rule.code,
            subjectKind: rule.subjectKind,
            subjectKey: c.subjectKey,
            grantFain: c.grantFain,
          });
        }
      }
    }

    db.exec('BEGIN');
    try {
      // AB#ST-046, criterion 1: a new type takes the next ID; an existing type keeps its ID.
      const upsertType = db.prepare(
        `INSERT INTO GMPA_ALERT_TYPE (ID, CODE, NAME, SUBJECT_KIND)
         VALUES ((SELECT COALESCE(MAX(ID), 0) + 1 FROM GMPA_ALERT_TYPE), ?, ?, ?)
         ON CONFLICT (CODE) DO UPDATE SET NAME = excluded.NAME, SUBJECT_KIND = excluded.SUBJECT_KIND`
      );
      for (const rule of rules) upsertType.run(rule.code, rule.name, rule.subjectKind);

      // AB#P-06, criterion 7: only the stored alerts of the types this run calculates are read, so the run never clears or
      // re-creates an alert of another type. Superseded rules are not calculated, so their stored alerts are not in the set.
      // Filtered in SQL.
      const ruleCodes = [...new Set(rules.filter((r) => !r.superseded).map((r) => r.code))];
      const storedRows = db
        .prepare(
          `SELECT ALERT_TYPE_CODE AS typeCode, SUBJECT_KIND AS subjectKind, SUBJECT_KEY AS subjectKey, GRANT_FAIN AS grantFain
           FROM GMPA_ALERT WHERE ALERT_TYPE_CODE IN (${ruleCodes.map(() => '?').join(', ')})`
        )
        .all(...ruleCodes) as unknown as StoredAlert[];
      const stored: StoredAlert[] = storedRows;
      const storedKeys = new Set(stored.map((s) => alertKey(s.typeCode, s.subjectKind, s.subjectKey)));

      // AB#ST-046, criterion 1: the alert row references its type by ALERT_TYPE_ID (the type was upserted above in this transaction).
      const insertAlert = db.prepare(
        `INSERT INTO GMPA_ALERT (ALERT_TYPE_ID, ALERT_TYPE_CODE, SUBJECT_KIND, SUBJECT_KEY, GRANT_FAIN, RAISED_AT)
         VALUES ((SELECT ID FROM GMPA_ALERT_TYPE WHERE CODE = ?), ?, ?, ?, ?, ?)`
      );
      const deleteAlert = db.prepare(
        'DELETE FROM GMPA_ALERT WHERE ALERT_TYPE_CODE = ? AND SUBJECT_KIND = ? AND SUBJECT_KEY = ?'
      );
      const insertEvent = db.prepare(
        `INSERT INTO GMPA_ALERT_EVENT (ALERT_TYPE_CODE, SUBJECT_KIND, SUBJECT_KEY, GRANT_FAIN, EVENT_TYPE, EVENT_AT)
         VALUES (?, ?, ?, ?, ?, ?)`
      );

      // AB#ST-012, criterion 2: a raised alert gets a RAISED event.
      let raised = 0;
      for (const [key, c] of current) {
        if (storedKeys.has(key)) continue;
        insertAlert.run(c.typeCode, c.typeCode, c.subjectKind, c.subjectKey, c.grantFain, at);
        insertEvent.run(c.typeCode, c.subjectKind, c.subjectKey, c.grantFain, 'RAISED', at);
        raised += 1;
      }

      // AB#ST-012, criterion 2: a stored alert no longer calculated is cleared and gets a CLEARED event.
      let cleared = 0;
      for (const s of stored) {
        if (current.has(alertKey(s.typeCode, s.subjectKind, s.subjectKey))) continue;
        deleteAlert.run(s.typeCode, s.subjectKind, s.subjectKey);
        insertEvent.run(s.typeCode, s.subjectKind, s.subjectKey, s.grantFain, 'CLEARED', at);
        cleared += 1;
      }

      // AB#ST-042, criterion 1 (TR-DAT-04): the CALC_ columns are filled after the alerts are stored, so CALC_ALERT_COUNT
      // reflects this run's alerts. Same transaction, so a failed run leaves them unchanged.
      calculatedColumnsModule().refreshCalculatedColumns(db);

      // AB#ST-014, criteria 1-2 (FR-ALR-03, BR-MET-06): the daily snapshot is stored after the refresh, in the same transaction.
      // AB#ST-038, criterion 1: the snapshot is stamped with the run time.
      storeAlertMetricsSnapshot(db, zonedDate(now), now);

      db.exec('COMMIT');
      return { raised, cleared, active: current.size };
    } catch (e) {
      db.exec('ROLLBACK');
      // AB#ST-038, criterion 3 (BR-MET-06): a failed run (including a failed metrics capture) is logged. The error text is not
      // logged, because it can contain database details; the run's stored data is unchanged after the rollback.
      console.error(`Nightly alert refresh and metrics capture failed for ${zonedDate(now)}; the changes were rolled back.`);
      throw e;
    }
  } finally {
    db.close();
  }
}

// AB#ST-024, criterion 2 (BR-ALR-33): the SF-425 report tile counts (Submissions Overdue, Submissions Overdue 14+ Days,
// Approvals Overdue, Approvals Overdue 14+ Days) from the stored active alerts, using the tile-to-alert mapping in
// alertCatalogue.ts. The alert type name is the name the rule is stored under in GMPA_ALERT_TYPE.
export function sf425ReportTiles(db: DatabaseSync): { tile: string; count: number }[] {
  ensureAlertSchema(db);
  const names = selectAll<{ name: string }>(
    db,
    `SELECT t.NAME AS name FROM GMPA_ALERT a JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE`
  ).map((r) => String(r.name));
  return sf425ReportTileCounts(names);
}
