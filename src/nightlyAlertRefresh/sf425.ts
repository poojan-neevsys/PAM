import { DatabaseSync } from 'node:sqlite';
import { isoDay } from './grantRules';
import { AlertCandidate, selectAll } from './shared';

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
export function selectSf425ReportRows(db: DatabaseSync): Sf425ReportRow[] {
  return selectAll<Sf425ReportRow>(
    db,
    `SELECT r.document_number AS documentNumber, g.fain AS grantFain, r.submit_date AS submitDate, r.due_date AS dueDate
     FROM grant_sf425_report r JOIN grant_record g ON g.id = r.grant_id
     ORDER BY r.document_number`
  );
}

// AB#ST-023, AB#ST-024: the SF-425 reports with the fields the Review rules read.
export function selectSf425ReviewRows(db: DatabaseSync): Sf425ReviewRow[] {
  return selectAll<Sf425ReviewRow>(
    db,
    `SELECT r.document_number AS documentNumber, g.fain AS grantFain, r.submit_date AS submitDate,
            r.due_date AS dueDate, r.agency_review_date AS agencyReviewDate, r.status AS status
     FROM grant_sf425_report r JOIN grant_record g ON g.id = r.grant_id
     ORDER BY r.document_number`
  );
}
