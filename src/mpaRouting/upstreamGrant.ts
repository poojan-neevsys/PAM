import { DatabaseSync } from 'node:sqlite';
import { findGrantIdByDocumentNumber, tableExists } from './lookup';

// AB#ST-005, criterion 1 (FR-MPA-01, BR-MPA-64): an assignment of a grant as Upstream returns it.
export interface UpstreamGrantAssignment {
  role: string;
  name: string;
  email: string;
  startDate: string;
  endDate: string;
}

// AB#ST-005, criterion 1 (BR-MPA-64): a grant as Upstream ("Upstream Ingest Ad Hoc") returns it for a document number.
export interface UpstreamGrant {
  fain: string;
  status: string;
  recipient: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  gsModule: string;
  assignments: UpstreamGrantAssignment[];
}

// AB#ST-005, criterion 1 (BR-MPA-64): system boundary to Upstream. Returns null when Upstream does not know the
// document number. No Upstream endpoint is defined in this repository, so a source must be supplied by the caller.
export interface UpstreamGrantSource {
  findGrantByDocumentNumber(documentNumber: string): Promise<UpstreamGrant | null>;
}

// AB#ST-005, criterion 1 (BR-MPA-64): when the document number is not yet a grant in PAM, the grant is requested from
// Upstream. Returns the Upstream grant to load, or null when there is nothing to load (no document number, grant already
// in PAM, or Upstream has no grant for the document number). When a grant must be loaded but no Upstream source is
// available, this throws, so the request is not routed without its grant. Runs before the routing transaction starts,
// because the Upstream call is asynchronous.
export async function fetchMissingGrant(
  db: DatabaseSync,
  documentNumber: string,
  source: UpstreamGrantSource | null
): Promise<UpstreamGrant | null> {
  const doc = documentNumber.trim();
  if (doc === '') return null;
  if (findGrantIdByDocumentNumber(db, doc) !== null) return null;
  if (source === null) throw new Error('Grant lookup in Upstream is not available.');
  const grant = await source.findGrantByDocumentNumber(doc);
  return grant !== null && grant.fain.trim() !== '' ? grant : null;
}

// AB#ST-005, criterion 1 (BR-MPA-64): loads the Upstream grant into PAM before routing. Grants are matched by FAIN, so a
// grant already in PAM is reused and only its missing assignments are added. The requested document number is stored
// against the grant, so later lookups by document number find it (findGrantIdByDocumentNumber). Runs inside the
// caller's transaction.
export function storeUpstreamGrant(db: DatabaseSync, grant: UpstreamGrant, documentNumber: string = ''): number {
  const fain = grant.fain.trim();
  const existing = db.prepare('SELECT id FROM grant_record WHERE fain = ?').get(fain) as unknown as { id: number } | undefined;
  let grantId: number;
  if (existing) {
    grantId = Number(existing.id);
  } else {
    const inserted = db
      .prepare(
        'INSERT INTO grant_record (fain, status, recipient, region, grant_program, program_office, gs_module) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(fain, grant.status, grant.recipient, grant.region, grant.grantProgram, grant.programOffice, grant.gsModule);
    grantId = Number(inserted.lastInsertRowid);
  }
  const findAssignment = db.prepare('SELECT id FROM grant_assignment WHERE grant_id = ? AND role = ? AND name = ?');
  // AB#ST-007, criterion 1 (BR-MPA-11): assignments loaded from Upstream are GrantSolutions assignments, so their source is
  // stored as "GMM User Primary Assignment" (the only source that makes an owner from GrantSolutions). The column is set
  // only when grant_assignment has it.
  const hasSource = (db.prepare('PRAGMA table_info(grant_assignment)').all() as unknown as { name: string }[]).some(
    (c) => c.name === 'source'
  );
  const addAssignment = hasSource
    ? db.prepare(
        'INSERT INTO grant_assignment (grant_id, role, name, phone, email, start_date, end_date, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      )
    : db.prepare('INSERT INTO grant_assignment (grant_id, role, name, phone, email, start_date, end_date) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (const a of grant.assignments) {
    if (findAssignment.get(grantId, a.role, a.name)) continue;
    if (hasSource) {
      addAssignment.run(grantId, a.role, a.name, '', a.email, a.startDate, a.endDate, 'GMM User Primary Assignment');
    } else {
      addAssignment.run(grantId, a.role, a.name, '', a.email, a.startDate, a.endDate);
    }
  }
  // AB#ST-005, criterion 1: the document number the grant was loaded for, so the next lookup finds the grant in PAM.
  db.exec(
    `CREATE TABLE IF NOT EXISTS grant_upstream_document (
       grant_id INTEGER NOT NULL REFERENCES grant_record(id),
       document_number TEXT NOT NULL,
       PRIMARY KEY (grant_id, document_number)
     )`
  );
  const doc = documentNumber.trim();
  if (doc !== '') {
    db.prepare('INSERT OR IGNORE INTO grant_upstream_document (grant_id, document_number) VALUES (?, ?)').run(grantId, doc);
  }
  return grantId;
}

// AB#ST-065, criterion 2 (FR-MPA-07, BR-MPA-65): the document number of the latest routed request that has the same
// subaccount and payee account pair. Returns '' when no routed request has the pair (or a value is missing).
export function findRoutedDocumentNumberBySubaccountAndPayee(
  db: DatabaseSync,
  subaccountNumber: string,
  payeeAccountNumber: string
): string {
  const subaccount = subaccountNumber.trim();
  const payee = payeeAccountNumber.trim();
  if (subaccount === '' || payee === '' || !tableExists(db, 'PAM_WF_PAYMENT_REQUEST')) return '';
  const row = db
    .prepare(
      `SELECT COALESCE(ROUTED_DOCUMENT_NUMBER, '') AS documentNumber
       FROM PAM_WF_PAYMENT_REQUEST
       WHERE SUBACCOUNT_NUMBER = ? AND PAYEE_ACCOUNT_NUMBER = ? AND COALESCE(ROUTED_DOCUMENT_NUMBER, '') <> ''
       ORDER BY ID DESC
       LIMIT 1`
    )
    .get(subaccount, payee) as unknown as { documentNumber: string } | undefined;
  return row ? row.documentNumber.trim() : '';
}
