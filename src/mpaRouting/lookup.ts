import { DatabaseSync } from 'node:sqlite';
import { RoutingAssignment, isActiveAssignment, isPrimaryAssignment } from './assignments';

// Routing details of a request that come with the intake message (values of the original PMS email).
export interface MpaRoutingDetails {
  documentNumber: string;
  recipientName: string;
  requestedAmount: string;
  // AB#ST-065, criterion 2 (FR-MPA-07, BR-MPA-65): the subaccount and payee account numbers of the request. They route the
  // request only when no document number is given.
  subaccountNumber?: string;
  payeeAccountNumber?: string;
}

export function tableExists(db: DatabaseSync, name: string): boolean {
  return !!db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
}

// AC1/AC3 (FR-MPA-02, PF-02): the grant of a document number, looked up in the grant data PAM already holds
// (document numbers of budgets, alerts and FFR reports). Returns null when no grant has that document number.
export function findGrantIdByDocumentNumber(db: DatabaseSync, documentNumber: string): number | null {
  const doc = documentNumber.trim();
  if (doc === '') return null;
  // AB#ST-005, criterion 1: grant_upstream_document holds the document numbers of grants loaded from Upstream.
  const tables = ['grant_document_budget', 'grant_alert', 'grant_ffr_report', 'grant_upstream_document'].filter((t) =>
    tableExists(db, t)
  );
  if (tables.length === 0) return null;
  const sql = tables
    .map((t) => `SELECT grant_id AS grantId FROM ${t} WHERE document_number = ?`)
    .join(' UNION ');
  const row = db
    .prepare(`${sql} ORDER BY grantId LIMIT 1`)
    .get(...tables.map(() => doc)) as unknown as { grantId: number } | undefined;
  return row ? Number(row.grantId) : null;
}

// AB#ST-007, criteria 1 and 3 (BR-MPA-10, split FAIN): the PMS document number summary of a parsed document number.
// Each row is a grant of the summary (grant_record: FAIN and grant program). The summary is the document number ->
// grant mapping PAM holds (budgets, alerts, FFR reports and grants loaded from Upstream). A split FAIN gives two (or
// more) rows; their owners are combined by the caller. Rows come in grant ID order.
export interface DocumentNumberSummaryGrant {
  grantId: number;
  fain: string;
  grantProgram: string;
}

export function findDocumentNumberSummary(db: DatabaseSync, documentNumber: string): DocumentNumberSummaryGrant[] {
  const doc = documentNumber.trim();
  if (doc === '') return [];
  const tables = ['grant_document_budget', 'grant_alert', 'grant_ffr_report', 'grant_upstream_document'].filter((t) =>
    tableExists(db, t)
  );
  if (tables.length === 0 || !tableExists(db, 'grant_record')) return [];
  const sql = tables
    .map((t) => `SELECT grant_id AS grantId FROM ${t} WHERE document_number = ?`)
    .join(' UNION ');
  const rows = db
    .prepare(
      `SELECT id AS grantId, fain AS fain, grant_program AS grantProgram FROM grant_record WHERE id IN (${sql}) ORDER BY id`
    )
    .all(...tables.map(() => doc)) as unknown as { grantId: number; fain: string; grantProgram: string | null }[];
  return rows.map((r) => ({ grantId: Number(r.grantId), fain: r.fain, grantProgram: r.grantProgram ?? '' }));
}

// AB#ST-007, criterion 3 (BR-MPA-10, split FAIN): every grant of the document number summary, in grant ID order.
export function findGrantIdsByDocumentNumber(db: DatabaseSync, documentNumber: string): number[] {
  return findDocumentNumberSummary(db, documentNumber).map((g) => g.grantId);
}

function tableColumns(db: DatabaseSync, table: string): Set<string> {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[];
  return new Set(rows.map((r) => r.name));
}

// BR-MPA-10 (FR-MPA-02): the grant's assignments with the primary flag, as computeOwnerEmails expects them.
// grant_assignment.source is read when the column exists (ContactStore adds it); when it is absent the source is
// empty, so the assignment is not an owner (BR-MPA-11 accepts only GrantSolutions primary or PAM sources).
export function loadGrantOwnerAssignments(db: DatabaseSync, grantId: number): RoutingAssignment[] {
  if (!tableExists(db, 'grant_assignment')) return [];
  const sourceSql = tableColumns(db, 'grant_assignment').has('source') ? 'source' : "'' AS source";
  const rows = db
    .prepare(
      `SELECT role, email, start_date AS startDate, end_date AS endDate, ${sourceSql} FROM grant_assignment WHERE grant_id = ? ORDER BY id`
    )
    .all(grantId) as unknown as { role: string; email: string; startDate: string; endDate: string; source: string | null }[];
  return rows.map((r) => ({
    role: r.role,
    email: r.email,
    startDate: r.startDate,
    endDate: r.endDate,
    primary: isPrimaryAssignment(r.role),
    source: r.source ?? '',
  }));
}

// BR-MPA-12 (FR-MPA-02, R20.1): reads the active flag of a payment review inbox. Accepts 1/true/Y/Yes/Active.
function isFlagOn(value: unknown): boolean {
  if (typeof value === 'number' || typeof value === 'bigint') return Number(value) === 1;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return ['1', 'true', 'y', 'yes', 'active'].includes(value.trim().toLowerCase());
  return false;
}

// BR-MPA-10 / BR-MPA-12 (FR-MPA-02): the active Payment Review Inboxes of a grant program, read from the
// payment_review_inbox table (grant_program, email, start_date, end_date and, when present, active).
// An inbox is used only when its active flag is on (when the table has one) and its dates include today.
// Without a grant program, or without the table, no inbox is added.
export function loadProgramInboxEmails(db: DatabaseSync, grantProgram: string, today: Date): string[] {
  const program = grantProgram.trim();
  if (program === '' || !tableExists(db, 'payment_review_inbox')) return [];
  const hasActive = tableColumns(db, 'payment_review_inbox').has('active');
  const activeSql = hasActive ? ', active AS active' : '';
  const rows = db
    .prepare(
      `SELECT email, start_date AS startDate, end_date AS endDate${activeSql} FROM payment_review_inbox WHERE grant_program = ? ORDER BY rowid`
    )
    .all(program) as unknown as { email: string; startDate: string; endDate: string; active?: unknown }[];
  return rows
    .filter((r) => r.email.trim() !== '')
    // BR-MPA-12: an inbox whose active flag is off is never used. Without an active column, dates alone decide.
    .filter((r) => isActiveAssignment({ active: hasActive ? isFlagOn(r.active) : true, startDate: r.startDate, endDate: r.endDate }, today))
    .map((r) => r.email);
}
