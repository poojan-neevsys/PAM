import { DatabaseSync } from 'node:sqlite';
import type { GrantRole } from './contactStore';

// contactStore is loaded lazily so the template constants below can be imported on their own.
function loadStore(): typeof import('./contactStore') {
  return require('./contactStore');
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

// AB#PAM-11, criteria 1 and 3 (FR-GDP-03, FR-GDP-06, FR-REC-03, FR-CON-03, FR-RPT-04): realistic values for the new fields of the
// seeded grants, contacts, SF-425 reports and users. Values are fixed or derived from the position of the record, so a re-run gives
// the same values.
const SEED_CONTACT_SOURCE = 'GrantSolutions';
// Job title by the contact's grant role code.
const ROLE_JOB_TITLES: Record<string, string> = {
  GMS: 'Grants Management Specialist',
  GMO: 'Grants Management Officer',
  PO: 'Program Official',
  PAO: 'Program Analyst',
  AO: 'Authorized Official',
  'PI/PD': 'Principal Investigator',
};
// Recipient-side roles (contact type Recipient); every other role is grantor staff (contact type Grantor).
const RECIPIENT_SIDE_ROLES: readonly string[] = ['AO', 'PI/PD'];
const contactTypeOf = (role: string): string => (RECIPIENT_SIDE_ROLES.includes(role) ? 'Recipient' : 'Grantor');

// The grant financial values and dates, from the grant's position and status. A closed grant has a past budget period.
function seedGrantFinance(index: number, closed: boolean) {
  const award = 250000 + (index % 10) * 75000;
  const obligated = Math.round(award * 0.8);
  const drawn = Math.round(obligated * (0.3 + (index % 5) * 0.1));
  return {
    totalAwardAmount: award,
    totalObligated: obligated,
    totalDrawnDown: drawn,
    availableBalance: obligated - drawn,
    currentBudgetStart: closed ? '2024-10-01' : '2026-10-01',
    currentBudgetEnd: closed ? '2025-09-30' : '2027-09-30',
    projectPeriodStart: '2023-10-01',
    projectPeriodEnd: closed ? '2025-09-30' : '2028-09-30',
  };
}

// A deterministic 12-character UEI (SAM.gov format: upper-case letters and digits) for a key, so a recipient keeps one UEI.
function seedUei(key: string): string {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0;
  return `UEI${h.toString(36).toUpperCase().padStart(9, '0')}`;
}

// AB#PAM-11, criteria 2-3 (FR-REC-03): writes the financial values and the UEI history of one grant. Values are only written while
// still empty, so an administrator's data is kept. The current UEI is set on grant_record last: the grant_record trigger then marks
// that row current in grant_uei (ContactStore). Every third grant also holds an earlier UEI with its own start date.
function seedGrantRecordDetails(db: DatabaseSync, grantId: number, recipient: string, index: number, closed: boolean): void {
  const f = seedGrantFinance(index, closed);
  db.prepare(
    `UPDATE grant_record SET total_award_amount = ?, total_obligated = ?, total_drawn_down = ?, available_balance = ?,
            current_budget_start = ?, current_budget_end = ?, budget_period_end = ?, project_period_start = ?, project_period_end = ?
      WHERE id = ? AND total_award_amount IS NULL`
  ).run(
    f.totalAwardAmount,
    f.totalObligated,
    f.totalDrawnDown,
    f.availableBalance,
    f.currentBudgetStart,
    f.currentBudgetEnd,
    f.currentBudgetEnd,
    f.projectPeriodStart,
    f.projectPeriodEnd,
    grantId
  );
  const held = db.prepare('SELECT COUNT(*) AS c FROM grant_uei WHERE grant_id = ?').get(grantId) as unknown as { c: number };
  if (Number(held.c) === 0) {
    if (index % 3 === 0) {
      db.prepare('INSERT INTO grant_uei (grant_id, uei, start_date, is_current) VALUES (?, ?, ?, 0)').run(
        grantId,
        seedUei(`${recipient} (earlier)`),
        '2019-03-15'
      );
    }
    const current = seedUei(recipient);
    db.prepare('INSERT INTO grant_uei (grant_id, uei, start_date, is_current) VALUES (?, ?, ?, 0)').run(grantId, current, '2024-07-01');
    db.prepare("UPDATE grant_record SET uei = ? WHERE id = ? AND uei = ''").run(current, grantId);
  }
}

// AB#PAM-11, criteria 1 and 3 (FR-RPT-04): two SF-425 reports of a grant, written once per grant: one submitted, received and
// reviewed, and one still to be submitted. The reviewer of the submitted report is the grant's GMO.
function seedSf425Reports(db: DatabaseSync, grantId: number, documentNumber: string, reviewer: string): void {
  const held = db.prepare('SELECT COUNT(*) AS c FROM grant_ffr_report WHERE grant_id = ?').get(grantId) as unknown as { c: number };
  if (Number(held.c) > 0) return;
  const add = db.prepare(
    `INSERT INTO grant_ffr_report (grant_id, document_number, reporting_period, reporting_frequency, due_date, submitted, submit_date,
       agency_review_date, status, received_date, review_status, reviewer, days_in_review, compliance_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  add.run(grantId, documentNumber, '2025-03-31', 'Semi-Annual', '2025-05-30', 1, '2025-05-12', '2025-06-20', 'Accepted', '2025-05-14', 'Accepted', reviewer, 37, 'Compliant');
  add.run(grantId, documentNumber, '2025-09-30', 'Semi-Annual', '2025-11-30', 0, '', '', 'Not Submitted', '', 'Not Yet Received', '', null, 'Pending');
}

// Idempotent: existing grants (by FAIN), contacts (by email) and assignments are skipped.
export function seedDemoData(path: string): void {
  const { splitName } = loadStore();
  const db = new DatabaseSync(path);
  try {
    db.exec('BEGIN');
    const findGrant = db.prepare('SELECT id FROM grant_record WHERE fain = ?');
    // AB#PAM-11, criteria 2-3: a new grant is written with its financial values (the UEI history is added by seedDemoGrantDetails).
    const addGrant = db.prepare(
      `INSERT INTO grant_record (fain, status, recipient, region, grant_program, program_office, gs_module, updated_at,
         total_award_amount, total_obligated, total_drawn_down, available_balance, current_budget_start, current_budget_end,
         budget_period_end, project_period_start, project_period_end)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    // AB#ST-007, criterion 2: a grant record created here gets its Last Updated time.
    const createdAt = new Date().toISOString();
    const findContact = db.prepare('SELECT id FROM contact WHERE email = ?');
    const addContact = db.prepare(
      'INSERT INTO contact (name, email, first_name, last_name, role, contact_type, source_system, job_title, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)'
    );
    const findAssign = db.prepare('SELECT id FROM grant_assignment WHERE grant_id = ? AND role = ? AND name = ?');
    const addAssign = db.prepare(
      'INSERT INTO grant_assignment (grant_id, role, name, phone, email, start_date, end_date) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    let n = 0;
    for (const [gi, g] of GRANTS.entries()) {
      let row = findGrant.get(g.fain) as { id: number } | undefined;
      if (!row) {
        const f = seedGrantFinance(gi, g.status === 'CLOSED');
        const r = addGrant.run(
          g.fain, g.status, g.recipient, g.region, g.grantProgram, g.programOffice, MGM_FAINS.has(g.fain) ? 'MGM' : 'GMM', createdAt,
          f.totalAwardAmount, f.totalObligated, f.totalDrawnDown, f.availableBalance, f.currentBudgetStart, f.currentBudgetEnd,
          f.currentBudgetEnd, f.projectPeriodStart, f.projectPeriodEnd
        );
        row = { id: Number(r.lastInsertRowid) };
      }
      for (const [role, name] of g.people) {
        const email = emailFor(name);
        const contactType = contactTypeOf(role);
        const jobTitle = ROLE_JOB_TITLES[role] ?? '';
        if (!findContact.get(email)) {
          const s = splitName(name);
          addContact.run(name, email, s.firstName, s.lastName, role, contactType, SEED_CONTACT_SOURCE, jobTitle);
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

// ST-032 / TPL-03, criterion 1: body of the 'SF-425 Submission Overdue' template. Stored with the
// ###...### tokens, replaced when the template is chosen; the sender's signature follows "Thank you,".
export const SF425_OVERDUE_TEMPLATE = {
  name: 'SF-425 Submission Overdue',
  alertType: 'SF-425 Delinquent',
  subject: 'SF-425 Submission Overdue',
  body:
    'This is a notice that your Federal Financial Report (FFR) SF-425 for grant ###FAIN### is overdue. ' +
    'Please submit your financial report as soon as possible through Payment Management Services (PMS) to resolve compliance issues. ' +
    'The following FFR SF-425 submission(s) is/are overdue: ###FFRItems###\n\n' +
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
    // AB#PAM-11, criterion 3: contacts written before these fields existed get them once (their role is still empty).
    const fillContact = db.prepare(
      "UPDATE contact SET role = ?, contact_type = ?, source_system = ?, job_title = ?, active = 1 WHERE email = ? AND role = ''"
    );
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
    for (const [gi, g] of GRANTS.entries()) {
      const row = findGrant.get(g.fain) as { id: number } | undefined;
      if (!row) continue;
      // AB#PAM-11, criteria 2-3: the grant's financial values and UEI history, and the contact fields of its people.
      seedGrantRecordDetails(db, row.id, g.recipient, gi, g.status === 'CLOSED');
      for (const [role, name] of g.people) {
        fillContact.run(role, contactTypeOf(role), SEED_CONTACT_SOURCE, ROLE_JOB_TITLES[role] ?? '', emailFor(name));
      }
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
      // AB#PAM-11, criteria 1 and 3 (FR-RPT-04): the SF-425 reports of the grant (written once per grant).
      const gmo = g.people.find(([r]) => r === 'GMO')?.[1] ?? '';
      seedSf425Reports(db, row.id, SEED_FINANCIAL_LINES[g.fain]?.[0]?.documentNumber ?? `DOC-${g.fain}`, gmo);
    }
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
    DEMO_GRANTS.forEach((g, i) => {
      let row = findGrant.get(g.fain) as { id: number } | undefined;
      if (!row) {
        row = { id: Number(addGrant.run(g.fain, g.status, g.recipient, g.region, g.grantProgram, g.programOffice, g.gsModule, at).lastInsertRowid) };
      }
      // AB#PAM-11, criteria 2-3: the financial values and UEI history of the demo grant (positions after the 8 named grants).
      seedGrantRecordDetails(db, row.id, g.recipient, GRANTS.length + i, g.status === 'Closed');
    });

    // AB#ST-029, criteria 1 and 3: the demo payment requests are written to PAM_WF_PAYMENT_REQUEST (the one table the queue reads).
    seedDemoPaymentRequests(db, new Date(at));

    // AB#ST-043, criterion 1: one test user per role group and feature group (PIV only, no password), in ALL_USERS and its group.
    const registerGroup = db.prepare('INSERT OR IGNORE INTO PAM_APP_GROUP (group_name, group_type) VALUES (?, ?)');
    registerGroup.run('ALL_USERS', 'all_users');
    for (const role of admin.ROLE_GROUP_CHOICES) registerGroup.run(role, 'role');
    for (const feature of admin.FEATURE_GROUP_CHOICES) registerGroup.run(feature, 'feature');
    const addUser = db.prepare(
      'INSERT OR IGNORE INTO PAM_APP_USER (user_email, first_name, last_name, user_type, status, sign_in_method, created_at, updated_at, last_login_at, login_count) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    // AB#PAM-11, criterion 3: the last login time and login count of a test user (a user row kept from an earlier seed gets them once).
    const fillUserLogin = db.prepare('UPDATE PAM_APP_USER SET last_login_at = ?, login_count = ? WHERE user_email = ? AND login_count = 0');
    const addLink = db.prepare('INSERT OR IGNORE INTO PAM_APP_USER_GROUP (user_email, group_name) VALUES (?, ?)');
    for (const group of [...admin.ROLE_GROUP_CHOICES, ...admin.FEATURE_GROUP_CHOICES]) {
      // Test accounts use example.org addresses only.
      const email = `test.${group.toLowerCase().replace(/_/g, '.')}@example.org`;
      const userType = group === 'ADMINISTRATORS' ? 'administrator' : 'basic';
      const loginCount = 5 + (group.length % 11);
      addUser.run(email, 'Test', group.replace(/_/g, ' '), userType, 'active', 'piv', at, at, at, loginCount);
      fillUserLogin.run(at, loginCount, email);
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
  seedDemoData(path); // seed
  seedDemoGrantDetails(path);
  seedDemoDataset(path); // AB#ST-043, criterion 1: the demo dataset (recipients, grants, payment requests, users, test mode)
  console.log('Demo data seeded.');
}
