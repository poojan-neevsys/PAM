import { DatabaseSync } from 'node:sqlite';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { GrantRole } from './contactStore';

// contactStore is loaded lazily so the template constants below can be imported on their own.
function loadStore(): typeof import('./contactStore') {
  return require('./contactStore');
}

// AB#PAM-11, criterion 1 (N-02): the reference list reader and writer are loaded lazily, as contactStore is above.
function loadConfigTables(): typeof import('./configTables') {
  return require('./configTables');
}

interface SeedGrant {
  fain: string;
  status: string;
  recipient: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  people: [GrantRole, string][];
}

const P = {
  alvarez: 'Maria Alvarez',
  baker: 'Tom Baker',
  chen: 'Wei Chen',
  davis: 'Priya Davis',
  evans: 'Jon Evans',
  foster: 'Lena Foster',
  garcia: 'Carlos Garcia',
  hughes: 'Amy Hughes',
  ito: 'Kenji Ito',
  jones: 'Sara Jones',
  khan: 'Omar Khan',
  lopez: 'Elena Lopez',
  moore: 'Dan Moore',
  nguyen: 'Linh Nguyen',
  owens: 'Rita Owens',
  patel: 'Neha Patel',
};

const GRANTS: SeedGrant[] = [
  { fain: '25-EAST-0001', status: 'ACTIVE', recipient: 'Harbor City Council', region: 'East', grantProgram: 'Clean Water', programOffice: 'Office of Water',
    people: [['GMS', P.alvarez], ['GMO', P.baker], ['PO', P.chen], ['PAO', P.foster], ['AO', P.davis], ['PI/PD', P.evans]] },
  { fain: '25-EAST-0002', status: 'ACTIVE', recipient: 'Harbor City Council', region: 'East', grantProgram: 'Clean Air', programOffice: 'Office of Air',
    people: [['GMS', P.alvarez], ['GMO', P.foster], ['PO', P.garcia], ['PAO', P.hughes], ['AO', P.davis], ['PI/PD', P.ito]] },
  // Two people in the same role (PO) to show alphabetical ordering.
  { fain: '25-WEST-0003', status: 'ACTIVE', recipient: 'Pacific Tribal Authority', region: 'West', grantProgram: 'Clean Water', programOffice: 'Office of Water',
    people: [['GMS', P.jones], ['GMO', P.khan], ['PO', P.moore], ['PO', P.lopez], ['PAO', P.hughes], ['AO', P.nguyen], ['PI/PD', P.owens]] },
  { fain: '25-WEST-0004', status: 'ACTIVE', recipient: 'Pacific Tribal Authority', region: 'West', grantProgram: 'Clean Air', programOffice: 'Office of Air',
    people: [['GMS', P.jones], ['GMO', P.baker], ['PO', P.patel], ['PAO', P.hughes], ['AO', P.nguyen], ['PI/PD', P.owens]] },
  { fain: '25-CENT-0005', status: 'ACTIVE', recipient: 'Prairie County', region: 'Central', grantProgram: 'Clean Water', programOffice: 'Office of Water',
    people: [['GMS', P.alvarez], ['GMO', P.khan], ['PO', P.chen], ['PAO', P.foster], ['AO', P.davis], ['PI/PD', P.evans]] },
  { fain: '25-CENT-0006', status: 'ACTIVE', recipient: 'Prairie County', region: 'Central', grantProgram: 'Clean Air', programOffice: 'Office of Air',
    people: [['GMS', P.jones], ['GMO', P.foster], ['PO', P.garcia], ['PAO', P.hughes], ['AO', P.davis], ['PI/PD', P.owens]] },
  { fain: '24-EAST-0007', status: 'CLOSED', recipient: 'Harbor City Council', region: 'East', grantProgram: 'Clean Water', programOffice: 'Office of Water',
    people: [['GMS', P.alvarez], ['GMO', P.baker], ['PO', P.chen], ['AO', P.davis]] },
  { fain: '24-WEST-0008', status: 'CLOSED', recipient: 'Pacific Tribal Authority', region: 'West', grantProgram: 'Clean Air', programOffice: 'Office of Air',
    people: [['GMS', P.jones], ['GMO', P.khan], ['PO', P.moore], ['AO', P.nguyen]] },
];

// ST-022: some open grants are MGM, the rest GMM.
const MGM_FAINS = new Set(['25-EAST-0001', '25-WEST-0003', '25-CENT-0005']);

function emailFor(name: string): string {
  return name.toLowerCase().replace(/[^a-z]+/g, '.') + '@example.org';
}

// AB#ST-019, FR-GDP-08 (criterion 1): demo Post-Award Amendments per grant (FAIN), stored in grant_paa.
interface SeedPaa {
  applicationNumber: string;
  paaType: string;
  dateReceived: string;
  status: string;
  substatus: string;
}

const SEED_PAAS: Record<string, SeedPaa[]> = {
  '25-EAST-0001': [
    { applicationNumber: 'APP-25-EAST-0001-1', paaType: 'Budget Revision', dateReceived: '2025-03-10', status: 'Open', substatus: 'Under Review' },
    { applicationNumber: 'APP-25-EAST-0001-2', paaType: 'Scope Change', dateReceived: '2025-01-15', status: 'Completed', substatus: 'Approved' },
  ],
  '25-WEST-0003': [
    { applicationNumber: 'APP-25-WEST-0003-1', paaType: 'Key Personnel Change', dateReceived: '2025-05-02', status: 'Open', substatus: 'Awaiting Documents' },
  ],
  '25-CENT-0006': [
    { applicationNumber: 'APP-25-CENT-0006-1', paaType: 'Budget Revision', dateReceived: '2025-02-20', status: 'Completed', substatus: 'Approved' },
  ],
};

// AB#ST-020, FR-GDP-09 (criterion 1): demo Non-Competing Continuations per grant (FAIN), stored in grant_ncc.
interface SeedNcc {
  applicationNumber: string;
  dateReceived: string;
  status: string;
  substatus: string;
}

const SEED_NCCS: Record<string, SeedNcc[]> = {
  '25-EAST-0002': [
    { applicationNumber: 'NCC-25-EAST-0002-1', dateReceived: '2025-04-01', status: 'Open', substatus: 'In Review' },
    { applicationNumber: 'NCC-25-EAST-0002-2', dateReceived: '2025-02-11', status: 'Complete', substatus: 'Funded' },
  ],
  '25-WEST-0004': [
    { applicationNumber: 'NCC-25-WEST-0004-1', dateReceived: '2025-06-03', status: 'Open', substatus: 'Awaiting Documents' },
  ],
};

// Idempotent: existing grants (by FAIN), contacts (by email) and assignments are skipped.
export function seedDemoData(path: string): void {
  const { splitName } = loadStore();
  const db = new DatabaseSync(path);
  try {
    db.exec('BEGIN');
    const findGrant = db.prepare('SELECT id FROM grant_record WHERE fain = ?');
    const addGrant = db.prepare(
      'INSERT INTO grant_record (fain, status, recipient, region, grant_program, program_office, gs_module, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    // AB#ST-007, criterion 2: a grant record created here gets its Last Updated time.
    const createdAt = new Date().toISOString();
    const findContact = db.prepare('SELECT id FROM contact WHERE email = ?');
    // AB#PAM-11, criterion 3 (FR-CON-03): each new contact gets its role, contact type, source and job title.
    const contactFields = seedContactFields();
    const addContact = db.prepare(
      'INSERT INTO contact (name, email, first_name, last_name, role, contact_type, source, job_title, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)'
    );
    const findAssign = db.prepare('SELECT id FROM grant_assignment WHERE grant_id = ? AND role = ? AND name = ?');
    const addAssign = db.prepare(
      'INSERT INTO grant_assignment (grant_id, role, name, phone, email, start_date, end_date) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    let n = 0;
    for (const g of GRANTS) {
      let row = findGrant.get(g.fain) as { id: number } | undefined;
      if (!row) {
        const r = addGrant.run(g.fain, g.status, g.recipient, g.region, g.grantProgram, g.programOffice, MGM_FAINS.has(g.fain) ? 'MGM' : 'GMM', createdAt);
        row = { id: Number(r.lastInsertRowid) };
      }
      for (const [role, name] of g.people) {
        const email = emailFor(name);
        if (!findContact.get(email)) {
          const s = splitName(name);
          const f = contactFields.get(email) ?? { role, contactType: '', source: '', jobTitle: '' };
          addContact.run(name, email, s.firstName, s.lastName, f.role, f.contactType, f.source, f.jobTitle);
        }
        if (!findAssign.get(row.id, role, name)) {
          n += 1;
          const phone = `555-01${String(n % 100).padStart(2, '0')}`;
          addAssign.run(row.id, role, name, phone, email, '2025-01-01', '');
        }
      }
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    db.close();
  }
}

// ST-030 / TPL-01, criterion 1: body of the 'UEI 120 / 60 / 30 Day Reminder' template. The sender's
// signature line is appended by the Send Email form after the closing "Thank you,".
export const UEI_REMINDER_TEMPLATE = {
  name: 'UEI 120 / 60 / 30 Day Reminder',
  alertType: 'UEI Exp 120 Days',
  subject: 'UEI 120 / 60 / 30 Day Reminder',
  body:
    'This is a courtesy message to inform you that the SAM.gov registration for ###RecipientName### with UEI ###UEINumber### is set to expire on ###ExpirationDate###. ' +
    'This is your [120 / 60 / 30]-day reminder to renew your registration at SAM.gov to avoid any delays with accessing your grant. ' +
    "Be sure to verify that your organization's information is up to date and accurate.\n\n" +
    'If you have any questions, please contact your Grants Management Team.\n\nThank you,',
};

// ST-031 / TPL-02, criterion 1: body of the 'UEI Expired Reminder' template. It is stored with the
// ###...### tokens; GET /send-email (server.ts) replaces them via convertEmailTemplateToEmailText and
// appends "\n\n<sender name>\n<sender email>" when the template is chosen.
export const UEI_EXPIRED_TEMPLATE = {
  name: 'UEI Expired Reminder',
  alertType: 'UEI Expired',
  subject: 'UEI Expired Reminder',
  body:
    'This is a notice that the SAM.gov registration for ###RecipientName### with UEI ###UEINumber### has expired on ###ExpirationDate###. ' +
    'Please start the renewal process for your UEI registration at SAM.gov to access your grant.\n\n' +
    'If you have any questions, please contact your Grants Management Team.\n\nThank you,',
};

// AB#PAM-14, G-EML-04 (AC4): the name the SF-425 template had before the rename. Databases seeded earlier still hold it, so
// the Send Email list maps it to the current name and lists the template once.
export const SF425_OVERDUE_LEGACY_NAME = 'SF-425 Submission Overdue';

// ST-032 / TPL-03, criterion 1: body of the 'SF-425 Submission Overdue' template. Stored with the
// ###...### tokens, replaced when the template is chosen; the sender's signature follows "Thank you,".
export const SF425_OVERDUE_TEMPLATE = {
  // AB#PAM-14, G-EML-04 (AC4): the template is listed as "Grant FFR SF-425 Submission Overdue".
  name: 'Grant FFR SF-425 Submission Overdue',
  alertType: 'SF-425 Delinquent',
  // AB#PAM-12, criterion 4: the subject carries the grant's FAIN (filled from ###FAIN### when the template is chosen).
  subject: 'ACF Grant ###FAIN### SF-425 Report Submission is Overdue',
  // AB#PAM-14, U-19.4 G-EML-17 (AC1): the paragraphs of the Appian body; the PMS name is linked and ###FFRItems### is the table.
  body:
    'Hello,\n\n' +
    'This is a courtesy message to inform you that your Federal Financial Report (FFR) SF-425 for grant ###FAIN### is overdue.\n\n' +
    'Please submit your financial report as soon as possible through Payment Management Services (PMS) to resolve compliance issues.\n\n' +
    'The following FFR SF-425 submission(s) is/are overdue:\n\n###FFRItems###\n\n' +
    'If you have any questions, please contact your Grants Management Team.\n\nThank you,',
};

// ST-033 / TPL-04, criterion 1: body of the 'No Drawdown' template. Stored with the ###...### tokens,
// replaced when the template is chosen; the sender's signature follows "Thank you,".
export const NO_DRAWDOWN_TEMPLATE = {
  name: 'No Drawdown',
  alertType: 'No Drawdown - 30 Days',
  subject: 'No Drawdown',
  body:
    'This is a notice that there has been no drawdown of funds for Grant ###FAIN### and Document Number ###DocumentNumber### with Obligation Period from ###ObligationPeriod###. ' +
    'All funds should be utilized within the obligation period.\n\n' +
    'If you have any questions, please contact your Grants Management Team.\n\nThank you,',
};

// ST-034 / TPL-05, criterion 1: body of the 'Full Drawdown' template. Stored with the ###...### tokens,
// replaced when the template is chosen; the sender's signature follows "Thank you,".
export const FULL_DRAWDOWN_TEMPLATE = {
  name: 'Full Drawdown',
  alertType: 'Full Drawdown 120 Days',
  subject: 'Full Drawdown',
  body:
    'This is a notice that there has been a full drawdown of funds for Grant ###FAIN### and Document Number ###DocumentNumber### with Obligation Period from ###ObligationPeriod###. ' +
    'No additional funds will be available for the remainder of the obligation period. ' +
    'We may choose to review transactions and reach back if any questions or concerns arise.\n\n' +
    'If you have any questions, please contact your Grants Management Team.\n\nThank you,',
};

// AB#ST-017, FR-GDP-06 (criterion 1): demo PMS document number lines per grant (FAIN), stored in grant_pms_fco_line. A document
// number shared by two grants (BR-GEN-12) is listed for both, each with its own PMS status (BR-MPA-31).
interface SeedFinancialLine {
  documentNumber: string;
  documentStatus: string;
  pmsStatus: string;
  fy: string;
  can: string;
  obligationStart: string;
  obligationEnd: string;
  authorized: number;
  charged: number;
  disbursed: number;
  expired: number | null;
}

const SEED_FINANCIAL_LINES: Record<string, SeedFinancialLine[]> = {
  '25-EAST-0001': [
    { documentNumber: 'DOC-ENT-0001', documentStatus: 'OPEN', pmsStatus: 'Open', fy: '2025', can: 'CAN-EAST0001', obligationStart: '2025-10-01', obligationEnd: '2026-09-30', authorized: 150000, charged: 62000.5, disbursed: 48000, expired: null },
    { documentNumber: 'DOC-25-EAST-0001-A', documentStatus: 'OPEN', pmsStatus: 'Open', fy: '2025', can: 'CAN-EAST0002', obligationStart: '2025-10-01', obligationEnd: '2026-09-30', authorized: 25000, charged: 9100.25, disbursed: 9100.25, expired: 1500 },
  ],
  '25-EAST-0002': [
    { documentNumber: 'DOC-ENT-0001', documentStatus: 'OPEN', pmsStatus: 'Pending', fy: '2025', can: 'CAN-EAST0003', obligationStart: '2025-10-01', obligationEnd: '2026-09-30', authorized: 80000, charged: 0, disbursed: 0, expired: 0 },
  ],
  '25-WEST-0003': [
    { documentNumber: 'DOC-25-WEST-0003-A', documentStatus: 'CLOSED', pmsStatus: 'Closed', fy: '2024', can: 'CAN-WEST0001', obligationStart: '2024-10-01', obligationEnd: '2025-09-30', authorized: 40000, charged: 40000, disbursed: 40000, expired: 0 },
    { documentNumber: 'DOC-25-WEST-0003-B', documentStatus: 'OPEN', pmsStatus: 'Open', fy: '2025', can: 'CAN-WEST0002', obligationStart: '', obligationEnd: '', authorized: 0, charged: 0, disbursed: 0, expired: null },
  ],
};

// AB#ST-043, criterion 1: the addendum tables (grant_paa, grant_ncc, grant_pms_fco_line) are created before the seed
// data is loaded. Same table definitions as ContactStore, so this also works on a database the store has not opened yet.
export function createAddendumTables(path: string): void {
  const db = new DatabaseSync(path);
  try {
    db.exec(
      "CREATE TABLE IF NOT EXISTS grant_paa (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, application_number TEXT NOT NULL DEFAULT '', paa_type TEXT NOT NULL DEFAULT '', date_received TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT '', substatus TEXT NOT NULL DEFAULT '')"
    );
    db.exec(
      "CREATE TABLE IF NOT EXISTS grant_ncc (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, application_number TEXT NOT NULL DEFAULT '', date_received TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT '', substatus TEXT NOT NULL DEFAULT '')"
    );
    // AB#ST-017, FR-GDP-06: the same table definition as ContactStore.
    db.exec(
      "CREATE TABLE IF NOT EXISTS grant_pms_fco_line (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, document_number TEXT NOT NULL DEFAULT '', document_status TEXT NOT NULL DEFAULT '', pms_status TEXT NOT NULL DEFAULT '', fy TEXT NOT NULL DEFAULT '', can TEXT NOT NULL DEFAULT '', obligation_start TEXT NOT NULL DEFAULT '', obligation_end TEXT NOT NULL DEFAULT '', authorized REAL NOT NULL DEFAULT 0, charged REAL NOT NULL DEFAULT 0, disbursed REAL NOT NULL DEFAULT 0, expired REAL)"
    );
  } finally {
    db.close();
  }
}

// AB#ST-019, FR-GDP-08 and AB#ST-020, FR-GDP-09 (criterion 1): demo Post-Award Amendments and Non-Competing Continuations
// per grant, for the Grant Information grids. A grant gets them only when it has none of that kind yet, so re-running the
// seed does not duplicate them. Run after seedDemoData (the grants must exist) and after createAddendumTables.
export function seedDemoGrantDetails(path: string): void {
  const db = new DatabaseSync(path);
  try {
    db.exec('BEGIN');
    // Idempotent: CREATE TABLE IF NOT EXISTS, so this also works if createAddendumTables was not run first.
    db.exec(
      "CREATE TABLE IF NOT EXISTS grant_paa (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, application_number TEXT NOT NULL DEFAULT '', paa_type TEXT NOT NULL DEFAULT '', date_received TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT '', substatus TEXT NOT NULL DEFAULT '')"
    );
    db.exec(
      "CREATE TABLE IF NOT EXISTS grant_ncc (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, application_number TEXT NOT NULL DEFAULT '', date_received TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT '', substatus TEXT NOT NULL DEFAULT '')"
    );
    db.exec(
      "CREATE TABLE IF NOT EXISTS grant_pms_fco_line (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, document_number TEXT NOT NULL DEFAULT '', document_status TEXT NOT NULL DEFAULT '', pms_status TEXT NOT NULL DEFAULT '', fy TEXT NOT NULL DEFAULT '', can TEXT NOT NULL DEFAULT '', obligation_start TEXT NOT NULL DEFAULT '', obligation_end TEXT NOT NULL DEFAULT '', authorized REAL NOT NULL DEFAULT 0, charged REAL NOT NULL DEFAULT 0, disbursed REAL NOT NULL DEFAULT 0, expired REAL)"
    );
    const findGrant = db.prepare('SELECT id FROM grant_record WHERE fain = ?');
    const countLines = db.prepare('SELECT COUNT(*) AS c FROM grant_pms_fco_line WHERE grant_id = ?');
    const addLine = db.prepare(
      'INSERT INTO grant_pms_fco_line (grant_id, document_number, document_status, pms_status, fy, can, obligation_start, obligation_end, authorized, charged, disbursed, expired) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    const countRows = db.prepare('SELECT COUNT(*) AS c FROM grant_paa WHERE grant_id = ?');
    const countNcc = db.prepare('SELECT COUNT(*) AS c FROM grant_ncc WHERE grant_id = ?');
    const addPaa = db.prepare(
      'INSERT INTO grant_paa (grant_id, application_number, paa_type, date_received, status, substatus) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const addNcc = db.prepare(
      'INSERT INTO grant_ncc (grant_id, application_number, date_received, status, substatus) VALUES (?, ?, ?, ?, ?)'
    );
    for (const g of GRANTS) {
      const row = findGrant.get(g.fain) as { id: number } | undefined;
      if (!row) continue;
      const lines = SEED_FINANCIAL_LINES[g.fain] ?? [];
      if (lines.length > 0 && Number((countLines.get(row.id) as unknown as { c: number }).c) === 0) {
        for (const l of lines) {
          addLine.run(row.id, l.documentNumber, l.documentStatus, l.pmsStatus, l.fy, l.can, l.obligationStart, l.obligationEnd, l.authorized, l.charged, l.disbursed, l.expired);
        }
      }
      const paas = SEED_PAAS[g.fain] ?? [];
      if (paas.length > 0 && Number((countRows.get(row.id) as unknown as { c: number }).c) === 0) {
        for (const p of paas) {
          addPaa.run(row.id, p.applicationNumber, p.paaType, p.dateReceived, p.status, p.substatus);
        }
      }
      const nccs = SEED_NCCS[g.fain] ?? [];
      if (nccs.length > 0 && Number((countNcc.get(row.id) as unknown as { c: number }).c) === 0) {
        for (const c of nccs) {
          addNcc.run(row.id, c.applicationNumber, c.dateReceived, c.status, c.substatus);
        }
      }
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    db.close();
  }
}

// AB#PAM-11, criterion 3 (FR-CON-03): the job title of each seeded contact, by its first role in GRANTS.
const CONTACT_JOB_TITLES: Record<string, string> = {
  GMS: 'Grants Management Specialist',
  GMO: 'Grants Management Officer',
  PO: 'Program Officer',
  PAO: 'Program Assistance Officer',
  AO: 'Authorized Organizational Representative',
  'PI/PD': 'Principal Investigator',
};

// AB#PAM-11, criterion 3: the source system of the seeded contacts (the Upstream data they stand for).
const SEED_CONTACT_SOURCE = 'Upstream';

interface SeedContactFields {
  role: string;
  contactType: string;
  source: string;
  jobTitle: string;
}

// AB#PAM-11, criterion 3 (FR-CON-03): role, contact type, source and job title of each seeded contact, keyed by email. The role
// is the first one the person holds in GRANTS; the recipient-side roles (AO, PI/PD) make a Recipient contact, the rest Grantor.
function seedContactFields(): Map<string, SeedContactFields> {
  const byEmail = new Map<string, SeedContactFields>();
  for (const g of GRANTS) {
    for (const [role, name] of g.people) {
      const email = emailFor(name);
      if (byEmail.has(email)) continue;
      byEmail.set(email, {
        role,
        contactType: role === 'AO' || role === 'PI/PD' ? 'Recipient' : 'Grantor',
        source: SEED_CONTACT_SOURCE,
        jobTitle: CONTACT_JOB_TITLES[role] ?? '',
      });
    }
  }
  return byEmail;
}

// AB#PAM-11, criterion 3: a demo UEI per recipient name (12 letters and digits), so the grants of one recipient share it.
function seedUeiFor(recipient: string): string {
  let h = 0;
  for (const ch of recipient.trim()) h = (h * 31 + ch.charCodeAt(0)) % 100000000;
  return `SEED${String(h).padStart(8, '0')}`;
}

const roundCents = (v: number): number => Math.round(v * 100) / 100;

// AB#PAM-11, criterion 3 (FR-GDP-03, FR-GDP-06, FR-REC-02, FR-CON-03, FR-RPT-04): the new fields of every seeded grant, contact and
// SF-425 report, with realistic demo values. Only empty values are filled (a value already stored is kept) and a grant gets its
// SF-425 reports only once, so the seed can run again. Run after the demo grants and contacts exist.
export function seedPamFieldValues(path: string): void {
  const db = new DatabaseSync(path);
  try {
    db.exec('BEGIN');
    const grants = db
      .prepare('SELECT id, fain, recipient, uei FROM grant_record ORDER BY id')
      .all() as unknown as { id: number; fain: string; recipient: string; uei: string }[];
    // Amounts and current budget period are filled once per grant (while the award amount is not recorded).
    const setGrant = db.prepare(
      `UPDATE grant_record SET total_award_amount = ?, total_obligated = ?, total_drawn_down = ?, available_balance = ?,
              current_budget_start = ?, current_budget_end = ?,
              budget_period_end = CASE WHEN budget_period_end = '' THEN ? ELSE budget_period_end END,
              project_period_start = CASE WHEN project_period_start = '' THEN ? ELSE project_period_start END,
              project_period_end = CASE WHEN project_period_end = '' THEN ? ELSE project_period_end END,
              uei = CASE WHEN TRIM(uei) = '' THEN ? ELSE uei END
        WHERE id = ? AND total_award_amount IS NULL`
    );
    const ueiCount = db.prepare('SELECT COUNT(*) AS c FROM grant_uei WHERE grant_id = ?');
    const addUei = db.prepare("INSERT INTO grant_uei (grant_id, uei, start_date, is_current) VALUES (?, ?, ?, 1)");
    const sf425Count = db.prepare('SELECT COUNT(*) AS c FROM grant_ffr_report WHERE grant_id = ?');
    const addSf425 = db.prepare(
      `INSERT INTO grant_ffr_report (grant_id, document_number, reporting_period, reporting_frequency, due_date, submitted, submit_date,
         agency_review_date, status, received_date, review_status, reviewer, days_in_review, compliance_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const fillContact = db.prepare(
      "UPDATE contact SET role = ?, contact_type = ?, source = ?, job_title = ?, is_active = 1 WHERE email = ? AND contact_type = ''"
    );
    for (const g of grants) {
      // The grant's numbers come from its FAIN: the last four digits set the amounts, the first two its budget year.
      const n = Number(g.fain.replace(/\D/g, '').slice(-4)) || 1;
      const yy = Number(g.fain.slice(0, 2));
      const year = Number.isInteger(yy) && yy >= 20 && yy <= 99 ? 2000 + yy : 2025;
      const budgetStart = `${year}-10-01`;
      const budgetEnd = `${year + 1}-09-30`;
      const projectEnd = `${year + 4}-09-30`;
      const award = 100000 + (n % 20) * 5000;
      const obligated = roundCents(award * 0.8);
      const drawn = roundCents(obligated * (0.2 + (n % 5) * 0.1));
      const uei = g.uei.trim() !== '' ? g.uei.trim() : seedUeiFor(g.recipient);
      setGrant.run(award, obligated, drawn, roundCents(obligated - drawn), budgetStart, budgetEnd, budgetEnd, budgetStart, projectEnd, uei, g.id);
      // AB#PAM-11, criterion 2: the grant's UEI history starts with its current UEI.
      if (Number((ueiCount.get(g.id) as unknown as { c: number }).c) === 0) addUei.run(g.id, uei, budgetStart);
      // AB#PAM-11, criterion 3 (FR-RPT-04): each document number of a seeded grant gets an SF-425 for its first period (submitted,
      // reviewed, in compliance) and one for the next period (open, not yet submitted).
      if (Number((sf425Count.get(g.id) as unknown as { c: number }).c) === 0) {
        const documents = [...new Set((SEED_FINANCIAL_LINES[g.fain] ?? []).map((l) => l.documentNumber).filter((d) => d !== ''))];
        for (const doc of documents) {
          addSf425.run(g.id, doc, `${year}-12-31`, 'Quarterly', `${year + 1}-01-30`, 1, `${year + 1}-01-27`, `${year + 1}-02-10`,
            'Submitted', `${year + 1}-01-27`, 'Approved', 'Agency Reviewer A', 14, 'In Compliance');
          addSf425.run(g.id, doc, `${year + 1}-06-30`, 'Quarterly', `${year + 1}-07-30`, 0, '', '', 'Not Submitted', '', '', '', null, 'Not Yet Due');
        }
      }
    }
    // AB#PAM-11, criterion 3 (FR-RPT-04): SF-425 reports that already exist (seeded or migrated before these columns were filled)
    // get the missing metadata too. Only blank values are filled, so a value already stored is kept.
    db.prepare(
      `UPDATE grant_ffr_report SET
          received_date = CASE WHEN TRIM(received_date) = '' AND submitted = 1 THEN submit_date ELSE received_date END,
          review_status = CASE WHEN TRIM(review_status) = '' AND submitted = 1 THEN 'Approved' ELSE review_status END,
          reviewer = CASE WHEN TRIM(reviewer) = '' AND submitted = 1 THEN 'Agency Reviewer A' ELSE reviewer END,
          days_in_review = CASE WHEN days_in_review IS NULL AND submitted = 1 THEN 14 ELSE days_in_review END,
          compliance_status = CASE WHEN TRIM(compliance_status) = '' THEN
            CASE WHEN submitted = 1 THEN 'In Compliance' ELSE 'Not Yet Due' END ELSE compliance_status END
        WHERE (submitted = 1 AND (TRIM(received_date) = '' OR TRIM(review_status) = '' OR TRIM(reviewer) = '' OR days_in_review IS NULL))
           OR TRIM(compliance_status) = ''`
    ).run();
    for (const [email, f] of seedContactFields()) fillContact.run(f.role, f.contactType, f.source, f.jobTitle, email);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    db.close();
  }
}

// AB#ST-043, criterion 1 (TR-DAT-05): the demo dataset loaded after the schema and the addendum tables. It brings the
// database to 40 recipients (grant_record.recipient values), 120 grants (the 8 above plus generated ones), 60 payment
// requests, one test user per role group and feature group (PAM_APP_USER, PAM_APP_USER_GROUP, PAM_APP_GROUP) and the test
// mode setting on (PAM_SETTING). Idempotent: rows that exist (by FAIN, request number, email, group or setting key) are kept,
// and an existing test mode setting is not overwritten, so a value an administrator saved stays.
export const DEMO_RECIPIENT_COUNT = 40;
export const DEMO_GRANT_COUNT = 120;
export const DEMO_PAYMENT_REQUEST_COUNT = 60;

const pad = (n: number, width: number): string => String(n).padStart(width, '0');

const DEMO_RECIPIENTS: string[] = [
  ...new Set(GRANTS.map((g) => g.recipient)),
  ...Array.from({ length: DEMO_RECIPIENT_COUNT - 3 }, (_, i) => `Demo Recipient ${pad(i + 1, 2)}`),
];

interface DemoGrant {
  fain: string;
  status: string;
  recipient: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  gsModule: string;
}

const DEMO_GRANTS: DemoGrant[] = Array.from({ length: DEMO_GRANT_COUNT - GRANTS.length }, (_, i) => {
  const water = i % 2 === 0;
  return {
    fain: `25-DEMO-${pad(i + 1, 4)}`,
    status: i % 8 === 7 ? 'Closed' : 'Open',
    recipient: DEMO_RECIPIENTS[i % DEMO_RECIPIENT_COUNT],
    region: ['East', 'West', 'Central'][i % 3],
    grantProgram: water ? 'Clean Water' : 'Clean Air',
    programOffice: water ? 'Office of Water' : 'Office of Air',
    gsModule: i % 4 === 0 ? 'MGM' : 'GMM',
  };
});

// The user administration and settings modules are loaded lazily, as contactStore is above.
function loadUserAdmin(): typeof import('./userAdmin') {
  return require('./userAdmin');
}

function loadSettings(): typeof import('./settings') {
  return require('./settings');
}

// The intake module (PAM_WF_PAYMENT_REQUEST and its schema) is loaded lazily, as the modules above are.
function loadIntake(): typeof import('./mpaIntake') {
  return require('./mpaIntake');
}

const DAY_MS = 86400000;

// AB#ST-029, criteria 1 and 3 (FR-MPA-03, FR-HOME-02): demo payment requests in PAM_WF_PAYMENT_REQUEST, each with a PA Request ID,
// workflow status, owners and due date. They cover the four queue tabs: Active (Open, due later), Needs Routing (no owners yet),
// Overdue (Open, due date passed) and Archive (decided). Each request has its received email (PAM_EMAIL_RECEIVED). A request is
// kept when its demo subject is already stored, so the seed can run again.
function seedDemoPaymentRequests(db: DatabaseSync, now: Date): void {
  const intake = loadIntake();
  const { randomUUID } = require('node:crypto') as typeof import('node:crypto');
  // The demo requests are routed to grants that have PMS financial lines, so their document numbers resolve to a grant.
  const withLines = GRANTS.filter((g) => (SEED_FINANCIAL_LINES[g.fain] ?? []).length > 0);
  const findEmail = db.prepare('SELECT ID AS id FROM PAM_EMAIL_RECEIVED WHERE SUBJECT = ?');
  const addEmail = db.prepare(
    `INSERT INTO PAM_EMAIL_RECEIVED (FROM_ADDRESS, TO_ADDRESSES, CC_ADDRESSES, SUBJECT, BODY_TEXT, BODY_HTML, RECEIVED_AT, PROCESSED, OUTCOME)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'processed')`
  );
  const addRequest = db.prepare(
    `INSERT INTO PAM_WF_PAYMENT_REQUEST
      (EMAIL_RECEIVED_ID, RECEIVED_AT, DUE_AT, DECISION_KEY, STATUS, ASSIGNED_EMAILS, ROUTED_DOCUMENT_NUMBER, REQUESTED_AMOUNT,
       DECISION_SOURCE, DECISION_USER, DECISION_AT)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const setRef = db.prepare('UPDATE PAM_WF_PAYMENT_REQUEST SET REQUEST_REF = ? WHERE ID = ?');
  const decidedStatuses = ['Approved', 'Rejected', 'Cancelled'];
  for (let j = 0; j < DEMO_PAYMENT_REQUEST_COUNT; j++) {
    const subject = `Demo payment request ${pad(j + 1, 4)}`;
    if (findEmail.get(subject)) continue;
    // Tabs by j: 0 Active, 1 Needs Routing, 2 Overdue, 3 Archive.
    const category = j % 4;
    const grant = withLines[j % withLines.length];
    // AB#ST-029, criterion 3: every demo request carries its grant's document number, so its grant's assigned users see it in
    // their queue (the queue scope). Needs Routing requests keep no owners, since routing is what sets them.
    const documentNumber = SEED_FINANCIAL_LINES[grant.fain][0].documentNumber;
    const ownerOf = (role: GrantRole): string => {
      const person = grant.people.find(([r]) => r === role);
      return person ? emailFor(person[1]) : '';
    };
    // Needs Routing has no owners yet (routing sets them); every other demo request is routed to the grant's GMS and GMO.
    const owners = category === 1 ? [] : [ownerOf('GMS'), ownerOf('GMO')].filter((e) => e !== '');
    const received = new Date(now.getTime() - (j + 1) * DAY_MS);
    // Overdue: the due date passed two days ago. The others are due in three to seven days.
    const due = category === 2 ? new Date(now.getTime() - 2 * DAY_MS) : new Date(now.getTime() + (3 + (j % 5)) * DAY_MS);
    const decided = category === 3;
    const status =
      category === 1 ? 'Needs Routing' : decided ? decidedStatuses[Math.floor(j / 4) % decidedStatuses.length] : 'Open';
    const emailId = Number(
      addEmail.run(
        'pms.requests@example.org',
        'mpa.intake@example.org',
        '',
        subject,
        'Demo payment request body.',
        '',
        received.toISOString()
      ).lastInsertRowid
    );
    const requestId = Number(
      addRequest.run(
        emailId,
        received.toISOString(),
        due.toISOString(),
        randomUUID(),
        status,
        owners.join(';'),
        documentNumber,
        '1250.00',
        decided ? 'In App' : null,
        decided ? owners[0] ?? 'PAM Demo' : null,
        decided ? new Date(received.getTime() + DAY_MS).toISOString() : null
      ).lastInsertRowid
    );
    setRef.run(intake.formatPaymentRequestId(requestId, received), requestId);
  }
}

export function seedDemoDataset(path: string): void {
  const admin = loadUserAdmin();
  const settings = loadSettings();
  const db = new DatabaseSync(path);
  try {
    admin.ensureUserAdminSchema(db);
    settings.ensureSettingsSchema(db);
    loadIntake().ensureMpaIntakeSchema(db);
    db.exec('BEGIN');
    const at = new Date().toISOString();

    const findGrant = db.prepare('SELECT id FROM grant_record WHERE fain = ?');
    const addGrant = db.prepare(
      'INSERT INTO grant_record (fain, status, recipient, region, grant_program, program_office, gs_module, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const g of DEMO_GRANTS) {
      if (!findGrant.get(g.fain)) {
        addGrant.run(g.fain, g.status, g.recipient, g.region, g.grantProgram, g.programOffice, g.gsModule, at);
      }
    }

    // AB#ST-029, criteria 1 and 3: the demo payment requests are written to PAM_WF_PAYMENT_REQUEST (the one table the queue reads).
    seedDemoPaymentRequests(db, new Date(at));

    // AB#ST-043, criterion 1: one test user per role group and feature group (PIV only, no password), in ALL_USERS and its group.
    const registerGroup = db.prepare('INSERT OR IGNORE INTO PAM_APP_GROUP (group_name, group_type) VALUES (?, ?)');
    registerGroup.run('ALL_USERS', 'all_users');
    for (const role of admin.ROLE_GROUP_CHOICES) registerGroup.run(role, 'role');
    for (const feature of admin.FEATURE_GROUP_CHOICES) registerGroup.run(feature, 'feature');
    const addUser = db.prepare(
      'INSERT OR IGNORE INTO PAM_APP_USER (user_email, first_name, last_name, user_type, status, sign_in_method, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    const addLink = db.prepare('INSERT OR IGNORE INTO PAM_APP_USER_GROUP (user_email, group_name) VALUES (?, ?)');
    for (const group of [...admin.ROLE_GROUP_CHOICES, ...admin.FEATURE_GROUP_CHOICES]) {
      // Test accounts use example.org addresses only.
      const email = `test.${group.toLowerCase().replace(/_/g, '.')}@example.org`;
      const userType = group === 'ADMINISTRATORS' ? 'administrator' : 'basic';
      addUser.run(email, 'Test', group.replace(/_/g, ' '), userType, 'active', 'piv', at, at);
      addLink.run(email, 'ALL_USERS');
      addLink.run(email, group);
    }

    // AB#ST-043, criterion 1: test mode is on in the seeded settings. Kept when a value is already saved.
    db.prepare(
      'INSERT OR IGNORE INTO PAM_SETTING (setting_key, setting_value, updated_at, updated_by) VALUES (?, ?, ?, ?)'
    ).run('pam.mode.test', 'true', at, 'seed');
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    db.close();
  }
}

// AB#FIX-03, criterion 1 (TPL-01 to TPL-05): the five alert templates loaded into gmpa_email_template at start-up.
export const ALERT_EMAIL_TEMPLATES = [
  UEI_REMINDER_TEMPLATE,
  UEI_EXPIRED_TEMPLATE,
  SF425_OVERDUE_TEMPLATE,
  NO_DRAWDOWN_TEMPLATE,
  FULL_DRAWDOWN_TEMPLATE,
];

// AB#FIX-03, criterion 1: inserts each of TPL-01 to TPL-05 whose name is not yet in gmpa_email_template. A row that exists is left as
// it is (text and on/off state), so nothing is duplicated and an administrator's choice is kept. Only these templates are written;
// other seed data stays out of the GMPA_ tables (AB#ST-040). Parameterized and idempotent.
export function seedEmailTemplates(path: string): void {
  const db = new DatabaseSync(path);
  try {
    // Same table definition as ContactStore, so this also works on a database the store has not opened yet.
    db.exec(
      "CREATE TABLE IF NOT EXISTS gmpa_email_template (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, alert_type TEXT NOT NULL, subject TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1)"
    );
    db.exec('BEGIN');
    const find = db.prepare('SELECT id FROM gmpa_email_template WHERE name = ?');
    const add = db.prepare('INSERT INTO gmpa_email_template (name, alert_type, subject, body, active) VALUES (?, ?, ?, ?, 1)');
    for (const t of ALERT_EMAIL_TEMPLATES) {
      if (!find.get(t.name)) add.run(t.name, t.alertType, t.subject, t.body);
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    db.close();
  }
}


// AB#PAM-11, criterion 1 (N-02): the four payment request alerts (BR-MPA-70). They are not in alert-types.csv, so the seed adds them
// under the alert area "Payment Request"; the Payment Requests Queue alert filter lists only this area.
const PAYMENT_REQUEST_ALERT_TYPES: string[] = ['PmtReq Needs Routing', 'PmtReq Overdue', 'PmtReq Due Soon', 'PmtReq Pending'];

// AB#PAM-11, criterion 1 (N-02): one CSV line split into its fields (a quoted field may hold commas and doubled quotes).
function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

// AB#PAM-11, criterion 1 (N-02): the rows of a list file in docs/reference/lov (header row first), keyed by the header names.
// The repository's docs folder is found from this module's folder, or from the working folder when the build is elsewhere.
function readLovCsv(file: string): Record<string, string>[] {
  const dirs = [resolve(__dirname, '..', 'docs', 'reference', 'lov'), resolve(process.cwd(), 'docs', 'reference', 'lov')];
  const dir = dirs.find((d) => existsSync(join(d, file)));
  if (dir === undefined) throw new Error(`Reference list file not found: ${file}`);
  const lines = readFileSync(join(dir, file), 'utf8').split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length === 0) return [];
  const header = parseCsvLine(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((l) => {
    const fields = parseCsvLine(l);
    return Object.fromEntries(header.map((h, i) => [h, (fields[i] ?? '').trim()]));
  });
}

// AB#PAM-11, criterion 1 (N-02, AC1): loads every list the filters read into the reference table (pam_config_item, category
// reference_list) from docs/reference: region, program office, grant program (with its program office), portfolio, GMM/MGM,
// grant status, budget period, alert type (with its alert area), payment request status and payment request type. Idempotent:
// a row that exists (including an edited one) is kept.
export function seedReferenceLists(path: string): void {
  const { PAYMENT_REQUEST_ALERT_AREA, REFERENCE_LIST, addReferenceRows } = loadConfigTables();
  const named = (file: string) =>
    readLovCsv(file)
      .filter((r) => (r.name ?? '') !== '')
      .map((r, i) => ({ key: r.name, value: r.name, sortOrder: i + 1 }));
  const programs = readLovCsv('grant-programs.csv').filter((r) => (r.name ?? '') !== '');
  addReferenceRows(path, REFERENCE_LIST.region, named('regions.csv'));
  addReferenceRows(path, REFERENCE_LIST.programOffice, named('program-offices.csv'));
  addReferenceRows(path, REFERENCE_LIST.grantProgram, named('grant-programs.csv'));
  addReferenceRows(path, REFERENCE_LIST.grantProgramOffice, programs.map((r, i) => ({ key: r.name, value: r.program_office ?? '', sortOrder: i + 1 })));
  addReferenceRows(path, REFERENCE_LIST.portfolio, named('portfolios.csv'));
  addReferenceRows(path, REFERENCE_LIST.gsModule, named('gs-modules.csv'));
  // AB#PAM-11, criterion 1 (AC1): the grant status list is the PMS status names in docs/reference (pms-statuses.csv).
  addReferenceRows(path, REFERENCE_LIST.grantStatus, named('pms-statuses.csv'));
  addReferenceRows(path, REFERENCE_LIST.budgetPeriod, named('obligation-period-buckets.csv'));
  const alertRows = readLovCsv('alert-types.csv').filter((r) => (r.name ?? '') !== '');
  const alerts = [
    ...alertRows.map((r, i) => ({ key: r.name, area: r.type ?? '', sortOrder: i + 1 })),
    ...PAYMENT_REQUEST_ALERT_TYPES.map((name, i) => ({ key: name, area: PAYMENT_REQUEST_ALERT_AREA, sortOrder: alertRows.length + i + 1 })),
  ];
  addReferenceRows(path, REFERENCE_LIST.alertType, alerts.map((a) => ({ key: a.key, value: a.key, sortOrder: a.sortOrder })));
  addReferenceRows(path, REFERENCE_LIST.alertTypeArea, alerts.map((a) => ({ key: a.key, value: a.area, sortOrder: a.sortOrder })));
  addReferenceRows(path, REFERENCE_LIST.paymentRequestStatus, named('payment-request-statuses.csv'));
  addReferenceRows(path, REFERENCE_LIST.paymentRequestType, named('payment-request-reasons.csv'));
}

// True when grant_record and grant_assignment both have no rows.
export function demoTablesEmpty(path: string): boolean {
  const db = new DatabaseSync(path);
  try {
    const count = (t: string) =>
      Number((db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get() as unknown as { c: number }).c);
    return count('grant_record') === 0 && count('grant_assignment') === 0;
  } finally {
    db.close();
  }
}

if (typeof require !== 'undefined' && require.main === module) {
  const path = process.env.PAM_DB_PATH ?? 'pam.db';
  const { ContactStore } = loadStore();
  // AB#ST-043, criterion 1: load order is schema, then addendum tables, then seed data.
  new ContactStore(path); // schema: creates tables if missing
  createAddendumTables(path); // addendum
  // AB#ST-045, criterion 1 (TR-DAT-07): the UPV2_* additions and the internal tables of the addendum.
  const upv2 = require('./upv2Addendum') as typeof import('./upv2Addendum');
  const addendumDb = new DatabaseSync(path);
  try {
    upv2.applyUpv2Addendum(addendumDb);
  } finally {
    addendumDb.close();
  }
  seedEmailTemplates(path); // AB#FIX-03, criterion 1: TPL-01 to TPL-05 when missing
  seedReferenceLists(path); // AB#PAM-11, criterion 1 (N-02): the filter reference lists from docs/reference
  seedDemoData(path); // seed
  seedDemoGrantDetails(path);
  seedDemoDataset(path); // AB#ST-043, criterion 1: the demo dataset (recipients, grants, payment requests, users, test mode)
  seedPamFieldValues(path); // AB#PAM-11, criterion 3: the grant, UEI, contact and SF-425 fields of every seeded row
  console.log('Demo data seeded.');
}
