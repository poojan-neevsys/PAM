// AB#ST-042 (TR-DAT-04): calculated columns named CALC_... hold values worked out during the sync or alert job, using the
// rules of the business rules document. The pure calculations have no load-time imports so that the unit tests can load
// this file from source (the same rule as nightlyAlertRefresh.ts); the only import is a type import, which is erased.
// The rules it uses are the same as the ones in financialSummary.ts (remainingAmount, isActiveDocument); keep the copies in step.
//
// Assumption: 03_Business_Rules.md is not in the repository, so the named columns use the rules below.
import type { DatabaseSync } from 'node:sqlite';

export const CALC_PMS_STATUS_READABLE = 'CALC_PMS_STATUS_READABLE';
export const CALC_TOTAL_REMAINING = 'CALC_TOTAL_REMAINING';
export const CALC_IS_CURRENT_DOC_NUM = 'CALC_IS_CURRENT_DOC_NUM';

// AB#ST-042, criterion 1: the readable PMS status. The code C means CLOSED (as isClosedGrantStatus in nightlyAlertRefresh.ts);
// any other non-blank status is shown trimmed and upper-cased; a blank status gives an empty string.
export function calcPmsStatusReadable(status: string | null | undefined): string {
  const normalized = String(status ?? '').trim().toUpperCase();
  if (normalized === '') return '';
  return normalized === 'C' ? 'CLOSED' : normalized;
}

// AB#ST-042, criterion 1 (BR-GEN-03, same as remainingAmount in financialSummary.ts): Remaining = Authorized - Disbursed -
// Expired when Authorized > 0, never below 0; otherwise 0. A missing expired amount counts as 0. Rounded to cents.
export function calcTotalRemaining(authorized: number, disbursed: number, expired: number | null): number {
  if (!Number.isFinite(authorized) || authorized <= 0) return 0;
  const d = Number.isFinite(disbursed) ? disbursed : 0;
  const e = expired !== null && Number.isFinite(expired) ? expired : 0;
  return Math.round(Math.max(0, authorized - d - e) * 100) / 100;
}

// AB#ST-042, criterion 1 (same as isActiveDocument in financialSummary.ts): 1 when the document number is not CLOSED, else 0.
export function calcIsCurrentDocNum(documentStatus: string | null | undefined): 1 | 0 {
  return String(documentStatus ?? '').trim().toUpperCase() !== 'CLOSED' ? 1 : 0;
}

// AB#ST-042, criterion 1: all CALC_ values of one document number line, keyed by column name.
export interface CalculatedLineInput {
  pmsStatus: string | null | undefined;
  authorized: number;
  disbursed: number;
  expired: number | null;
  documentStatus: string | null | undefined;
}

export function calculatedColumnsForLine(line: CalculatedLineInput): Record<string, string | number> {
  return {
    [CALC_PMS_STATUS_READABLE]: calcPmsStatusReadable(line.pmsStatus),
    [CALC_TOTAL_REMAINING]: calcTotalRemaining(line.authorized, line.disbursed, line.expired),
    [CALC_IS_CURRENT_DOC_NUM]: calcIsCurrentDocNum(line.documentStatus),
  };
}

// AB#ST-042, criterion 1: the persisted CALC_ columns. They are stored on the tables the alert job reads, so the values are
// filled by the job that runs after the nightly load (the alert refresh, nightlyAlertRefresh.ts). Column names are fixed here.
// Assumptions (the business rules document is not in the repository):
// - grant_record: CALC_PMS_STATUS_READABLE (the grant's PMS status), CALC_TOTAL_REMAINING (sum of the Remaining of the grant's
//   active document lines), CALC_ALERT_COUNT (active alerts on the grant, GRANT subject).
// - grant_pms_fco_line: CALC_TOTAL_REMAINING (Remaining of the line), CALC_IS_CURRENT_DOC_NUM (1 when the document is not
//   CLOSED, else 0), CALC_ALERT_COUNT (active alerts on the document number, DOCUMENT subject).
export const CALC_ALERT_COUNT = 'CALC_ALERT_COUNT';

const CALC_COLUMN_DEFINITIONS: Record<string, readonly { name: string; type: string }[]> = {
  grant_record: [
    { name: CALC_PMS_STATUS_READABLE, type: 'TEXT NULL' },
    { name: CALC_TOTAL_REMAINING, type: 'REAL NULL' },
    { name: CALC_ALERT_COUNT, type: 'INTEGER NULL' },
  ],
  grant_pms_fco_line: [
    { name: CALC_TOTAL_REMAINING, type: 'REAL NULL' },
    { name: CALC_IS_CURRENT_DOC_NUM, type: 'INTEGER NULL' },
    { name: CALC_ALERT_COUNT, type: 'INTEGER NULL' },
  ],
};

function tableExists(db: DatabaseSync, table: string): boolean {
  return db.prepare("SELECT 1 AS found FROM sqlite_master WHERE type = 'table' AND name = ?").get(table) !== undefined;
}

// AB#ST-042, criterion 1: adds the CALC_ columns to the tables that exist and lack them (databases created before this rule).
export function ensureCalculatedColumnSchema(db: DatabaseSync): void {
  for (const [table, columns] of Object.entries(CALC_COLUMN_DEFINITIONS)) {
    if (!tableExists(db, table)) continue;
    const existing = new Set(
      (db.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[]).map((c) => String(c.name))
    );
    for (const column of columns) {
      if (!existing.has(column.name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column.name} ${column.type}`);
    }
  }
}

interface CalcLineRow {
  rid: number;
  grantId: number;
  documentNumber: string | null;
  documentStatus: string | null;
  authorized: number;
  disbursed: number;
  expired: number | null;
}

// AB#ST-042, criterion 1: fills the CALC_ columns of every grant and PMS document line from the stored data and the stored
// active alerts. Run inside the alert refresh transaction, after the alerts are stored, so the alert counts are current.
// Tables that do not exist are skipped. Rows are written by rowid, one statement per row.
export function refreshCalculatedColumns(db: DatabaseSync): void {
  const alertCounts = (kind: string): Map<string, number> => {
    const counts = new Map<string, number>();
    if (!tableExists(db, 'GMPA_ALERT')) return counts;
    const rows = db
      .prepare('SELECT SUBJECT_KEY AS subjectKey, COUNT(*) AS n FROM GMPA_ALERT WHERE SUBJECT_KIND = ? GROUP BY SUBJECT_KEY')
      .all(kind) as unknown as { subjectKey: string; n: number }[];
    for (const r of rows) counts.set(String(r.subjectKey), Number(r.n));
    return counts;
  };

  const lines: CalcLineRow[] = [];
  if (tableExists(db, 'grant_pms_fco_line')) {
    const documentAlerts = alertCounts('DOCUMENT');
    const updateLine = db.prepare(
      `UPDATE grant_pms_fco_line SET CALC_TOTAL_REMAINING = ?, CALC_IS_CURRENT_DOC_NUM = ?, CALC_ALERT_COUNT = ? WHERE rowid = ?`
    );
    const rows = db
      .prepare(
        `SELECT rowid AS rid, grant_id AS grantId, document_number AS documentNumber, document_status AS documentStatus,
                authorized AS authorized, disbursed AS disbursed, expired AS expired
         FROM grant_pms_fco_line`
      )
      .all() as unknown as CalcLineRow[];
    for (const r of rows) {
      const documentNumber = String(r.documentNumber ?? '').trim();
      const remaining = calcTotalRemaining(Number(r.authorized), Number(r.disbursed), r.expired === null || r.expired === undefined ? null : Number(r.expired));
      const isCurrent = calcIsCurrentDocNum(r.documentStatus);
      const alertCount = documentNumber === '' ? 0 : (documentAlerts.get(documentNumber) ?? 0);
      updateLine.run(remaining, isCurrent, alertCount, r.rid);
      lines.push({ ...r, documentNumber, documentStatus: r.documentStatus });
    }
  }

  if (tableExists(db, 'grant_record')) {
    const grantAlerts = alertCounts('GRANT');
    // Grant total: the Remaining of the grant's active (not CLOSED) document lines, rounded to cents.
    const totalByGrant = new Map<number, number>();
    for (const l of lines) {
      if (calcIsCurrentDocNum(l.documentStatus) !== 1) continue;
      const remaining = calcTotalRemaining(Number(l.authorized), Number(l.disbursed), l.expired === null || l.expired === undefined ? null : Number(l.expired));
      totalByGrant.set(Number(l.grantId), Math.round(((totalByGrant.get(Number(l.grantId)) ?? 0) + remaining) * 100) / 100);
    }
    const updateGrant = db.prepare(
      'UPDATE grant_record SET CALC_PMS_STATUS_READABLE = ?, CALC_TOTAL_REMAINING = ?, CALC_ALERT_COUNT = ? WHERE rowid = ?'
    );
    const grants = db
      .prepare('SELECT rowid AS rid, id AS id, fain AS fain, status AS status FROM grant_record')
      .all() as unknown as { rid: number; id: number; fain: string | null; status: string | null }[];
    for (const g of grants) {
      const fain = String(g.fain ?? '').trim();
      const alertCount = fain === '' ? 0 : (grantAlerts.get(fain) ?? 0);
      updateGrant.run(calcPmsStatusReadable(g.status), totalByGrant.get(Number(g.id)) ?? 0, alertCount, g.rid);
    }
  }
}
