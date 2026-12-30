import { DatabaseSync } from 'node:sqlite';
import { splitName } from './contactModel';
import { EVENT_RECORD_TYPES, EVENT_TYPE_SENT_EMAIL, EventRecordType, grantRecordId } from './eventModel';
import { GRANTS_SAVED_FILTER_GRID } from './grantModel';
import { PaymentRequestEmailLog, SentEmailAttachment } from './paymentModel';

export class StoreCore {
  protected db: DatabaseSync;

  // Database file of this store; the payment request decision opens its own handle on it (ST-017).
  readonly path: string;

  // AB#R-50, criterion 2: the person's name for each email (lower case key): the PAM user's first and last name, else the contact's
  // name. An email with no match is left out, so the caller keeps showing the email.
  displayNamesByEmail(emails: string[]): Map<string, string> {
    const names = new Map<string, string>();
    const keys = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter((e) => e !== ''))];
    const hasUsers =
      this.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'PAM_APP_USER'").get() !== undefined;
    for (const key of keys) {
      if (hasUsers) {
        const u = this.db
          .prepare('SELECT first_name AS firstName, last_name AS lastName FROM PAM_APP_USER WHERE LOWER(TRIM(user_email)) = ?')
          .get(key) as unknown as { firstName: string; lastName: string } | undefined;
        const full = u ? `${String(u.firstName).trim()} ${String(u.lastName).trim()}`.replace(/\s+/g, ' ').trim() : '';
        if (full !== '') {
          names.set(key, full);
          continue;
        }
      }
      const c = this.db
        .prepare("SELECT name FROM contact WHERE LOWER(TRIM(email)) = ? AND TRIM(name) <> '' ORDER BY id LIMIT 1")
        .get(key) as unknown as { name: string } | undefined;
      if (c) names.set(key, String(c.name).trim());
    }
    return names;
  }

  constructor(path: string) {
    this.path = path;
    this.db = new DatabaseSync(path);
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS contact (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL)'
    );
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS grant_record (id INTEGER PRIMARY KEY AUTOINCREMENT, fain TEXT NOT NULL, status TEXT NOT NULL DEFAULT \'\', region TEXT NOT NULL DEFAULT \'\', grant_program TEXT NOT NULL DEFAULT \'\', program_office TEXT NOT NULL DEFAULT \'\')'
    );
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS grant_assignment (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, role TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT \'\', email TEXT NOT NULL DEFAULT \'\', start_date TEXT NOT NULL DEFAULT \'\', end_date TEXT NOT NULL DEFAULT \'\')'
    );
    // ST-003: recipient column added for existing databases.
    const cols = this.db.prepare('PRAGMA table_info(grant_record)').all() as unknown as { name: string }[];
    if (!cols.some((c) => c.name === 'recipient')) {
      this.db.exec("ALTER TABLE grant_record ADD COLUMN recipient TEXT NOT NULL DEFAULT ''");
    }
    // ST-004: source on assignments and portfolio on grants, added for existing databases.
    const acols = this.db.prepare('PRAGMA table_info(grant_assignment)').all() as unknown as { name: string }[];
    if (!acols.some((c) => c.name === 'source')) {
      this.db.exec("ALTER TABLE grant_assignment ADD COLUMN source TEXT NOT NULL DEFAULT 'PAM'");
    }
    // ST-005: last-updated stamp on assignments (empty until a writer records it).
    if (!acols.some((c) => c.name === 'updated_at')) {
      this.db.exec("ALTER TABLE grant_assignment ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''");
    }
    const gcols =this.db.prepare('PRAGMA table_info(grant_record)').all() as unknown as { name: string }[];
    if (!gcols.some((c) => c.name === 'portfolio')) {
      this.db.exec("ALTER TABLE grant_record ADD COLUMN portfolio TEXT NOT NULL DEFAULT ''");
    }
    // ST-022: GrantSolutions module of the grant, "GMM" or "MGM".
    if (!gcols.some((c) => c.name === 'gs_module')) {
      this.db.exec("ALTER TABLE grant_record ADD COLUMN gs_module TEXT NOT NULL DEFAULT 'GMM'");
    }
    // AB#ST-007, criterion 2 (FR-GEN-07): "Last Updated" of the grant record, stamped on create (seed) and on update
    // (setGrantUei). Existing grant records are backfilled below, once grant_history exists.
    if (!gcols.some((c) => c.name === 'updated_at')) {
      this.db.exec("ALTER TABLE grant_record ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''");
    }
    // ST-007: recipient UEI, extra contact fields and per-grant history.
    if (!gcols.some((c) => c.name === 'uei')) {
      this.db.exec("ALTER TABLE grant_record ADD COLUMN uei TEXT NOT NULL DEFAULT ''");
    }
    for (const col of ['job_title', 'department', 'comment']) {
      if (!acols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE grant_assignment ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    if (!acols.some((c) => c.name === 'portal_access')) {
      this.db.exec('ALTER TABLE grant_assignment ADD COLUMN portal_access INTEGER NOT NULL DEFAULT 0');
    }
    // AB#FIX-02, criterion 3 (TR-JOB-01, AB#ST-048 criterion 3): the manual flag the nightly full refresh reads on grant_assignment
    // (a row with IS_MANUALLY_DEFINED = 1 is kept). Added for existing databases; nullable, default 0.
    if (!acols.some((c) => c.name === 'IS_MANUALLY_DEFINED')) {
      this.db.exec('ALTER TABLE grant_assignment ADD COLUMN IS_MANUALLY_DEFINED INTEGER NULL DEFAULT 0');
    }
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS grant_history (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, event TEXT NOT NULL, created_at TEXT NOT NULL)'
    );
    // AB#ST-009, criterion 1 (NFR-AUD-01): a history row of a data change keeps its user, changed field, old value and new
    // value (columns added for existing databases; empty for rows written before they existed).
    const ghcols = this.db.prepare('PRAGMA table_info(grant_history)').all() as unknown as { name: string }[];
    for (const col of ['user_name', 'field', 'old_value', 'new_value']) {
      if (!ghcols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE grant_history ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    // AB#ST-007, criterion 2: grant records that existed before updated_at was added get their last recorded change:
    // the latest grant history entry, else the latest grantor assignment edit. When neither exists the actual change
    // date is unknown, so the value stays empty (the migration time is not written in its place).
    // Only rows still empty are touched, so the stored value is kept after that.
    this.db
      .prepare(
        `UPDATE grant_record SET updated_at = COALESCE(
           (SELECT MAX(h.created_at) FROM grant_history h WHERE h.grant_id = grant_record.id),
           (SELECT MAX(a.updated_at) FROM grant_assignment a WHERE a.grant_id = grant_record.id AND a.updated_at <> ''),
           '')
         WHERE updated_at = ''`
      )
      .run();
    // Home dashboard: period end dates, PAM notes (with tag) and payment requests.
    for (const col of ['budget_period_end', 'project_period_end']) {
      if (!gcols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE grant_record ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    // AB#ST-012, FR-GRID-02: State/Territory and Business Type of the recipient (Recipients filters), added for existing databases.
    for (const col of ['recipient_state', 'business_type']) {
      if (!gcols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE grant_record ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    // AB#ST-014, FR-GDP-03: Funding Opportunity Number and the overall project period start (Grant Summary card), added for
    // existing databases; empty when not recorded.
    // AB#PAM-15, G-PRD-21 (AC2) and AB#ST-019 (BR-ALR-20): Grant Type (funding type; DISCRETIONARY for a discretionary grant, used by
    // the Carryover Available alert), added for existing databases; empty when not recorded.
    for (const col of ['funding_opportunity_number', 'project_period_start', 'funding_type']) {
      if (!gcols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE grant_record ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS grant_note (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, note TEXT NOT NULL, tag TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)"
    );
    // The notes of a recipient (by UEI) and of a payment request (PAM_WF_PAYMENT_REQUEST.ID): the same columns as the data load.
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS recipient_note (id INTEGER PRIMARY KEY AUTOINCREMENT, uei TEXT NOT NULL, note TEXT NOT NULL, tag TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)"
    );
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS payment_request_note (id INTEGER PRIMARY KEY AUTOINCREMENT, request_id INTEGER NOT NULL, note TEXT NOT NULL, created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)"
    );
    // AB#R-61: the task of a note (due date yyyy-mm-dd and status name), added for existing databases; empty when the note has no task.
    for (const table of ['grant_note', 'recipient_note']) {
      const has = new Set((this.db.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[]).map((c) => c.name));
      for (const col of ['task_due_date', 'task_status']) {
        if (!has.has(col)) this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS payment_request (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, request_number TEXT NOT NULL, alert TEXT NOT NULL DEFAULT '', received_date TEXT NOT NULL DEFAULT '', due_date TEXT NOT NULL DEFAULT '')"
    );
    // ST-010 (Payment Requests Queue, Archive tab): decision columns, added for existing databases.
    const prcols = this.db.prepare('PRAGMA table_info(payment_request)').all() as unknown as { name: string }[];
    for (const col of ['decision', 'decision_by', 'decision_on']) {
      if (!prcols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE payment_request ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    // ST-008 AC1: organization of PAM-created contacts, added for existing databases.
    const ccols = this.db.prepare('PRAGMA table_info(contact)').all() as unknown as { name: string }[];
    if (!ccols.some((c) => c.name === 'organization')) {
      this.db.exec("ALTER TABLE contact ADD COLUMN organization TEXT NOT NULL DEFAULT ''");
    }
    // Separate first/last name fields; existing combined names are split once.
    for (const col of ['first_name', 'last_name']) {
      if (!ccols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE contact ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    this.backfillNames();
    // ST-008 AC3: history for contact edits, kept even when the contact has no grant.
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS contact_history (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL, event TEXT NOT NULL, created_at TEXT NOT NULL)'
    );
    // AB#ST-009, criterion 1 (NFR-AUD-01): user, changed field, old and new value of a contact change (added for existing databases).
    const chcols = this.db.prepare('PRAGMA table_info(contact_history)').all() as unknown as { name: string }[];
    for (const col of ['user_name', 'field', 'old_value', 'new_value']) {
      if (!chcols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE contact_history ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    // ST-009: email templates (GMPA_EMAIL_TEMPLATE) and the alerts they match.
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS gmpa_email_template (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, alert_type TEXT NOT NULL, subject TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1)"
    );
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS grant_alert (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, alert_type TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1)'
    );
    // ST-026 / BR-EML-01: data behind the ###...### template placeholders.
    if (!gcols.some((c) => c.name === 'uei_expiration_date')) {
      this.db.exec("ALTER TABLE grant_record ADD COLUMN uei_expiration_date TEXT NOT NULL DEFAULT ''");
    }
    const alcols = this.db.prepare('PRAGMA table_info(grant_alert)').all() as unknown as { name: string }[];
    // AB#ST-016, criterion 2 (FR-GDP-05): the recipient's EIN and UEI registration status, empty when not recorded.
    for (const col of ['recipient_ein', 'uei_registration_status']) {
      if (!gcols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE grant_record ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    if (!alcols.some((c) => c.name === 'document_number')) {
      this.db.exec("ALTER TABLE grant_alert ADD COLUMN document_number TEXT NOT NULL DEFAULT ''");
    }
    // AB#ST-004, BR-MET-05: the day an alert became active (yyyy-mm-dd), for "% over 30 days" on Home; empty when unknown.
    if (!alcols.some((c) => c.name === 'active_since')) {
      this.db.exec("ALTER TABLE grant_alert ADD COLUMN active_since TEXT NOT NULL DEFAULT ''");
    }
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS grant_document_budget (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, document_number TEXT NOT NULL, budget_start TEXT NOT NULL DEFAULT '', budget_end TEXT NOT NULL DEFAULT '')"
    );
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS grant_ffr_report (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, document_number TEXT NOT NULL, reporting_period TEXT NOT NULL DEFAULT '', reporting_frequency TEXT NOT NULL DEFAULT '', due_date TEXT NOT NULL DEFAULT '', submitted INTEGER NOT NULL DEFAULT 0)"
    );
    // AB#ST-018, FR-GDP-07: the Submit Date, Agency Review Date and Status of an SF-425 report, added for existing databases;
    // empty when not recorded.
    const frcols = this.db.prepare('PRAGMA table_info(grant_ffr_report)').all() as unknown as { name: string }[];
    for (const col of ['submit_date', 'agency_review_date', 'status']) {
      if (!frcols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE grant_ffr_report ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    // AB#ST-019, FR-GDP-08: the Post-Award Amendments of a grant (Grant Information grid).
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS grant_paa (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, application_number TEXT NOT NULL DEFAULT '', paa_type TEXT NOT NULL DEFAULT '', date_received TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT '', substatus TEXT NOT NULL DEFAULT '')"
    );
    // AB#ST-020, FR-GDP-09: the Non-Competing Continuations (NCCs) of a grant (Grant Information grid).
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS grant_ncc (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, application_number TEXT NOT NULL DEFAULT '', date_received TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT '', substatus TEXT NOT NULL DEFAULT '')"
    );
    // AB#ST-017, FR-GDP-06: the PMS document number lines (FCO lines) of a grant, read by the Financial Summary.
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS grant_pms_fco_line (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, document_number TEXT NOT NULL DEFAULT '', document_status TEXT NOT NULL DEFAULT '', pms_status TEXT NOT NULL DEFAULT '', fy TEXT NOT NULL DEFAULT '', can TEXT NOT NULL DEFAULT '', obligation_start TEXT NOT NULL DEFAULT '', obligation_end TEXT NOT NULL DEFAULT '', authorized REAL NOT NULL DEFAULT 0, charged REAL NOT NULL DEFAULT 0, disbursed REAL NOT NULL DEFAULT 0, expired REAL)"
    );
    // ST-017 AC1: event log for grants, recipients and payment requests.
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS event_log (id INTEGER PRIMARY KEY AUTOINCREMENT, record_type TEXT NOT NULL, record_id TEXT NOT NULL, event_type_id INTEGER NOT NULL, event_type TEXT NOT NULL, user_name TEXT NOT NULL DEFAULT 'System', old_value TEXT NOT NULL DEFAULT '', new_value TEXT NOT NULL DEFAULT '', comment TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)"
    );
    // ST-012 AC5: the changed field of an event (field name, old and new value), added for existing databases.
    const evcols = this.db.prepare('PRAGMA table_info(event_log)').all() as unknown as { name: string }[];
    if (!evcols.some((c) => c.name === 'field')) {
      this.db.exec("ALTER TABLE event_log ADD COLUMN field TEXT NOT NULL DEFAULT ''");
    }
    // AB#ST-016, criterion 3 (FR-HIS-01): the sent email (PAM_EMAIL_SENT id) of a Sent Email event, 0 when none; for "View Email".
    if (!evcols.some((c) => c.name === 'email_id')) {
      this.db.exec('ALTER TABLE event_log ADD COLUMN email_id INTEGER NOT NULL DEFAULT 0');
    }
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS writeback_error_log(id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, attempt INTEGER NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL)'
    );
    // AB#ST-059, criterion 2 (TR-INT-05): Upstream writeback errors (contact and assignment changes) are logged here.
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS UPV2_ADMIN_WRITEBACK_ERROR_LOG (ID INTEGER PRIMARY KEY AUTOINCREMENT, GRANT_ID INTEGER NOT NULL, ATTEMPT INTEGER NOT NULL, MESSAGE TEXT NOT NULL, CREATED_AT TEXT NOT NULL)"
    );
    // ST-009 AC2: PAM_EMAIL_SENT log of sent emails (with template type).
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS pam_email_sent (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER, recipient TEXT NOT NULL DEFAULT '', sender_name TEXT NOT NULL, sender_email TEXT NOT NULL, to_addresses TEXT NOT NULL, cc_addresses TEXT NOT NULL DEFAULT '', bcc_addresses TEXT NOT NULL DEFAULT '', subject TEXT NOT NULL, template_type TEXT NOT NULL, test_mode INTEGER NOT NULL DEFAULT 0, sent_at TEXT NOT NULL)"
    );
    // ST-028 / BR-EML-03: the sent body is logged too (column added for existing databases).
    const ecols = this.db.prepare('PRAGMA table_info(pam_email_sent)').all() as unknown as { name: string }[];
    if (!ecols.some((c) => c.name === 'body')) {
      this.db.exec("ALTER TABLE pam_email_sent ADD COLUMN body TEXT NOT NULL DEFAULT ''");
    }
    // AB#ST-010, criterion 1 (NFR-AUD-02): the HTML part of a sent email is stored with its plain-text body (empty when none).
    if (!ecols.some((c) => c.name === 'body_html')) {
      this.db.exec("ALTER TABLE pam_email_sent ADD COLUMN body_html TEXT NOT NULL DEFAULT ''");
    }
    // ST-012 (Emails tab): the Request ID of a payment request email (routing emails), empty for other emails.
    if (!ecols.some((c) => c.name === 'payment_request_ref')) {
      this.db.exec("ALTER TABLE pam_email_sent ADD COLUMN payment_request_ref TEXT NOT NULL DEFAULT ''");
    }
    // AB#ST-016, criterion 3 (FR-HIS-01): Sent Email events written before email_id existed get the id of their sent email
    // when it can be established: the same grant, subject and template, sent within about a minute of the event (the closest
    // one is taken). Events with no such email keep 0 (no "View Email" link). Only rows still at 0 are touched.
    // AB#ST-012, criterion 1 (NFR-AUD-04): the event_log update trigger refuses every UPDATE, so it is lifted only for this
    // one-time link backfill (it runs on every start, so it cannot fail on the trigger); installLogImmutability() reinstates it.
    this.db.exec('DROP TRIGGER IF EXISTS event_log_no_update');
    this.db
      .prepare(
        `UPDATE event_log SET email_id = COALESCE((
           SELECT p.id FROM pam_email_sent p
           WHERE p.grant_id = CAST(REPLACE(event_log.record_id, 'g-', '') AS INTEGER)
             AND p.subject = event_log.new_value
             AND p.template_type = event_log.comment
             AND ABS(julianday(p.sent_at) - julianday(event_log.created_at)) < 0.001
           ORDER BY ABS(julianday(p.sent_at) - julianday(event_log.created_at)), p.id
           LIMIT 1
         ), 0)
         WHERE record_type = 'grant' AND event_type_id = ${EVENT_TYPE_SENT_EMAIL} AND email_id = 0`
      )
      .run();
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS pam_email_outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, payload TEXT NOT NULL, state TEXT NOT NULL, created_at TEXT NOT NULL)"
    );
    // AB#ST-010, criterion 1 (NFR-AUD-02): the attachments of a sent email (filename, content type and bytes), kept with its record.
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS pam_email_sent_attachment (id INTEGER PRIMARY KEY AUTOINCREMENT, email_sent_id INTEGER NOT NULL REFERENCES pam_email_sent(id), file_name TEXT NOT NULL, content_type TEXT NOT NULL DEFAULT '', size_bytes INTEGER NOT NULL DEFAULT 0, content BLOB NOT NULL)"
    );
    // AB#ST-015, criteria 2-3 (FR-GRID-05): the grid columns each user chose for a grid (PAM_USER_GRID_PREFERENCE).
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS PAM_USER_GRID_PREFERENCE (USER_EMAIL TEXT NOT NULL, GRID_ID TEXT NOT NULL, COLUMN_KEYS TEXT NOT NULL DEFAULT '', UPDATED_AT TEXT NOT NULL DEFAULT '', PRIMARY KEY (USER_EMAIL, GRID_ID))"
    );
    // AB#ST-020, FR-FLT-02 (criterion 1): the saved filters of each user (PAM_USER_SAVED_FILTER); FILTERS is JSON of the
    // filter values by field name.
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS PAM_USER_SAVED_FILTER (ID INTEGER PRIMARY KEY AUTOINCREMENT, USER_EMAIL TEXT NOT NULL, NAME TEXT NOT NULL, FILTERS TEXT NOT NULL DEFAULT '{}', CREATED_AT TEXT NOT NULL DEFAULT '')"
    );
    // AB#ST-021, FR-FLT-03: IS_DEFAULT marks the user's default saved filter (1), added for existing databases.
    const sfcols = this.db.prepare('PRAGMA table_info(PAM_USER_SAVED_FILTER)').all() as unknown as { name: string }[];
    if (!sfcols.some((c) => c.name === 'IS_DEFAULT')) {
      this.db.exec('ALTER TABLE PAM_USER_SAVED_FILTER ADD COLUMN IS_DEFAULT INTEGER NOT NULL DEFAULT 0');
    }
    // AB#ST-019, criteria 1-2: each saved filter belongs to one grid (GRID_ID) and keeps the keyword and the selected tab.
    // Existing rows were all saved from the Grants grid.
    if (!sfcols.some((c) => c.name === 'GRID_ID')) {
      this.db.exec(`ALTER TABLE PAM_USER_SAVED_FILTER ADD COLUMN GRID_ID TEXT NOT NULL DEFAULT '${GRANTS_SAVED_FILTER_GRID}'`);
    }
    if (!sfcols.some((c) => c.name === 'KEYWORD')) {
      this.db.exec("ALTER TABLE PAM_USER_SAVED_FILTER ADD COLUMN KEYWORD TEXT NOT NULL DEFAULT ''");
    }
    if (!sfcols.some((c) => c.name === 'TAB')) {
      this.db.exec("ALTER TABLE PAM_USER_SAVED_FILTER ADD COLUMN TAB TEXT NOT NULL DEFAULT ''");
    }
    // AB#PAM-11, criterion 1 (FR-GDP-03, FR-GDP-06, FR-REC-03, FR-CON-03, FR-RPT-04): the grant, contact and SF-425 fields the
    // Appian screens show. Added to the existing tables for databases created before them; existing rows keep their values and
    // get the defaults (empty text, NULL amounts and days).
    this.addMissingColumns('grant_record', [
      ['total_award_amount', 'REAL NULL'],
      ['total_obligated', 'REAL NULL'],
      ['total_drawn_down', 'REAL NULL'],
      ['available_balance', 'REAL NULL'],
      ['current_budget_start', "TEXT NOT NULL DEFAULT ''"],
      ['current_budget_end', "TEXT NOT NULL DEFAULT ''"],
    ]);
    this.addMissingColumns('contact', [
      ['role', "TEXT NOT NULL DEFAULT ''"],
      ['contact_type', "TEXT NOT NULL DEFAULT ''"],
      ['source', "TEXT NOT NULL DEFAULT ''"],
      ['job_title', "TEXT NOT NULL DEFAULT ''"],
      ['is_active', 'INTEGER NOT NULL DEFAULT 1'],
      ['phone', "TEXT NOT NULL DEFAULT ''"],
    ]);
    this.addMissingColumns('grant_ffr_report', [
      ['received_date', "TEXT NOT NULL DEFAULT ''"],
      ['review_status', "TEXT NOT NULL DEFAULT ''"],
      ['reviewer', "TEXT NOT NULL DEFAULT ''"],
      ['days_in_review', 'INTEGER NULL'],
      ['compliance_status', "TEXT NOT NULL DEFAULT ''"],
    ]);
    // AB#PAM-11, criterion 2 (FR-REC-03): a grant can hold several UEIs over time, each with its start date; is_current marks the
    // one in use. grant_record.uei keeps the current UEI for the pages that read it. Existing UEIs are copied in once as current.
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS grant_uei (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, uei TEXT NOT NULL, start_date TEXT NOT NULL DEFAULT '', is_current INTEGER NOT NULL DEFAULT 0)"
    );
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_grant_uei_grant ON grant_uei (grant_id)');
    this.db.exec(
      `INSERT INTO grant_uei (grant_id, uei, start_date, is_current)
       SELECT g.id, TRIM(g.uei), '', 1 FROM grant_record g
        WHERE TRIM(g.uei) <> '' AND NOT EXISTS (SELECT 1 FROM grant_uei u WHERE u.grant_id = g.id)`
    );
    // AB#ST-015, criterion 1 (NFR-PRF-02): about 42,000 to 65,000 grants and a few hundred thousand rows in the largest tables.
    // Indexes on the columns every per-grant, per-contact and history lookup filters on, so those reads do not scan whole
    // tables. Created with IF NOT EXISTS, so existing databases get them on the next start; no stored data is changed.
    this.installVolumeIndexes();
    // AB#P-01, criterion 2: the grid and workflow lookup indexes (also created with IF NOT EXISTS).
    this.installWorkflowIndexes();
    // AB#ST-012, criterion 1 (NFR-AUD-04): history and email log rows are write-once. Installed after the migrations above.
    this.installLogImmutability();
    // ST-028 / BR-EML-03, criterion 1: 'pending' rows are never audited here (send not confirmed);
    // only rows marked 'sent' whose log write did not finish are completed now.
    this.flushEmailAudits();
  }

  // AB#ST-015, criterion 1 (NFR-PRF-02): indexes for the volumes in the requirement. Only indexes are added; no rows change.
  protected installVolumeIndexes(): void {
    const indexes = [
      'CREATE INDEX IF NOT EXISTS idx_grant_record_fain ON grant_record (fain)',
      // AB#ST-015, criterion 1 (NFR-PRF-02): the Recipients filter and recipient grouping read grants by recipient.
      'CREATE INDEX IF NOT EXISTS idx_grant_record_recipient ON grant_record (recipient)',
      'CREATE INDEX IF NOT EXISTS idx_grant_assignment_grant ON grant_assignment (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_grant_assignment_email ON grant_assignment (email)',
      'CREATE INDEX IF NOT EXISTS idx_contact_email ON contact (email)',
      'CREATE INDEX IF NOT EXISTS idx_grant_history_grant ON grant_history (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_grant_note_grant ON grant_note (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_grant_alert_grant ON grant_alert (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_grant_document_budget_grant ON grant_document_budget (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_grant_ffr_report_grant ON grant_ffr_report (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_grant_paa_grant ON grant_paa (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_grant_ncc_grant ON grant_ncc (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_grant_pms_fco_line_grant ON grant_pms_fco_line (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_payment_request_grant ON payment_request (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_event_log_record ON event_log (record_type, record_id)',
      'CREATE INDEX IF NOT EXISTS idx_pam_email_sent_grant ON pam_email_sent (grant_id)',
      'CREATE INDEX IF NOT EXISTS idx_contact_history_email ON contact_history (email)',
    ];
    for (const sql of indexes) this.db.exec(sql);
  }

  // AB#P-01, criterion 2: the columns the grids filter, sort and join on (grant status, assignee, assignment role, alert type,
  // due dates, document number). Only indexes are added; no rows change. Kept apart from installVolumeIndexes (ST-015).
  protected installWorkflowIndexes(): void {
    const indexes = [
      'CREATE INDEX IF NOT EXISTS idx_grant_record_status ON grant_record (status)',
      'CREATE INDEX IF NOT EXISTS idx_grant_assignment_name ON grant_assignment (name)',
      'CREATE INDEX IF NOT EXISTS idx_grant_assignment_role ON grant_assignment (role)',
      // By Contact finds the people who are only on assignments.
      'CREATE INDEX IF NOT EXISTS idx_grant_assignment_person ON grant_assignment (email, name)',
      // The grids read each grant's staff in name order, and each people filter reads the names of one role: both from the index alone.
      'DROP INDEX IF EXISTS idx_grant_assignment_grant_name',
      'CREATE INDEX IF NOT EXISTS idx_grant_assignment_grant_people ON grant_assignment (grant_id, name, role, start_date, end_date)',
      'DROP INDEX IF EXISTS idx_grant_assignment_role_person',
      'CREATE INDEX IF NOT EXISTS idx_grant_assignment_role_people ON grant_assignment (role, name, email, start_date, end_date)',
      // The Recipients grid finds the grants of each recipient shown by its trimmed name and UEI.
      'CREATE INDEX IF NOT EXISTS idx_grant_record_recipient_uei ON grant_record (TRIM(recipient), TRIM(uei))',
      'CREATE INDEX IF NOT EXISTS idx_grant_alert_type ON grant_alert (alert_type)',
      'CREATE INDEX IF NOT EXISTS idx_grant_alert_document ON grant_alert (document_number)',
      'CREATE INDEX IF NOT EXISTS idx_grant_ffr_report_document ON grant_ffr_report (document_number)',
      'CREATE INDEX IF NOT EXISTS idx_grant_ffr_report_due ON grant_ffr_report (due_date)',
      'CREATE INDEX IF NOT EXISTS idx_grant_document_budget_document ON grant_document_budget (document_number)',
      'CREATE INDEX IF NOT EXISTS idx_grant_pms_fco_line_document ON grant_pms_fco_line (document_number)',
      'CREATE INDEX IF NOT EXISTS idx_payment_request_due ON payment_request (due_date)',
    ];
    for (const sql of indexes) this.db.exec(sql);
    // Indexes on tables the alert refresh and the MPA intake create. Each is created only when the table and column exist
    // (created on the next start when the table is created after this store).
    const deployedIndexes: [string, string, string][] = [
      ['GMPA_ALERT', 'GRANT_FAIN', 'idx_gmpa_alert_grant_fain'],
      ['GMPA_ALERT', 'SUBJECT_KEY', 'idx_gmpa_alert_subject_key'],
      ['GMPA_ALERT', 'ALERT_TYPE_CODE', 'idx_gmpa_alert_type_code'],
      ['PAM_WF_PAYMENT_REQUEST', 'REQUEST_REF', 'idx_pam_wf_payment_request_ref'],
      ['PAM_WF_PAYMENT_REQUEST', 'ROUTED_DOCUMENT_NUMBER', 'idx_pam_wf_payment_request_document'],
      ['PAM_WF_PAYMENT_REQUEST', 'DUE_AT', 'idx_pam_wf_payment_request_due'],
    ];
    for (const [table, column, name] of deployedIndexes) {
      if (this.hasTable(table) && this.hasColumn(table, column)) {
        this.db.exec(`CREATE INDEX IF NOT EXISTS ${name} ON ${table} (${column})`);
      }
    }
  }

  // AB#ST-012, criterion 1 (NFR-AUD-04): the database refuses any UPDATE or DELETE of the history and email log tables, so a
  // refused attempt leaves the entry unchanged. No user update of event_log is allowed, email_id included; the Sent Email
  // link is set only by the one-time backfill in the constructor, which lifts this trigger while it runs.
  protected installLogImmutability(): void {
    for (const table of ['grant_history', 'contact_history', 'pam_email_sent', 'pam_email_sent_attachment']) {
      this.db.exec(
        `CREATE TRIGGER IF NOT EXISTS ${table}_no_update BEFORE UPDATE ON ${table} BEGIN SELECT RAISE(ABORT, 'History and email logs cannot be changed.'); END`
      );
      this.db.exec(
        `CREATE TRIGGER IF NOT EXISTS ${table}_no_delete BEFORE DELETE ON ${table} BEGIN SELECT RAISE(ABORT, 'History and email logs cannot be deleted.'); END`
      );
    }
    this.db.exec(
      "CREATE TRIGGER IF NOT EXISTS event_log_no_update BEFORE UPDATE ON event_log BEGIN SELECT RAISE(ABORT, 'History and email logs cannot be changed.'); END"
    );
    this.db.exec(
      "CREATE TRIGGER IF NOT EXISTS event_log_no_delete BEFORE DELETE ON event_log BEGIN SELECT RAISE(ABORT, 'History and email logs cannot be deleted.'); END"
    );
    this.installIntakeLogImmutability();
  }

  // AB#ST-012, criterion 1 (NFR-AUD-04): the received-email and workflow event-history tables are written by the MPA intake,
  // so they may not exist yet. Their triggers are installed for each table that exists; this runs at construction and
  // before the store reads those tables, so a table created later is protected once the store next uses it.
  protected installIntakeLogImmutability(): void {
    for (const table of ['PAM_EMAIL_RECEIVED', 'PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY']) {
      if (!this.hasTable(table)) continue;
      this.db.exec(
        `CREATE TRIGGER IF NOT EXISTS ${table}_no_update BEFORE UPDATE ON ${table} BEGIN SELECT RAISE(ABORT, 'History and email logs cannot be changed.'); END`
      );
      this.db.exec(
        `CREATE TRIGGER IF NOT EXISTS ${table}_no_delete BEFORE DELETE ON ${table} BEGIN SELECT RAISE(ABORT, 'History and email logs cannot be deleted.'); END`
      );
    }
  }

  // ST-017 AC1: stores one event for a grant, recipient or payment request.
  // user is the acting user; when empty the event is an automation event and is stored as "System".
  recordEvent(e: {
    recordType: EventRecordType;
    recordId: string;
    eventTypeId: number;
    eventType: string;
    user?: string;
    field?: string;
    oldValue?: string;
    newValue?: string;
    comment?: string;
    // AB#ST-016, criterion 3: the sent email of a Sent Email event (0 or omitted when none).
    emailId?: number;
  }): void {
    if (!(EVENT_RECORD_TYPES as readonly string[]).includes(e.recordType)) throw new Error('Invalid record type.');
    if (!Number.isInteger(e.eventTypeId) || e.eventType.trim() === '') throw new Error('Invalid event type.');
    this.db
      .prepare(
        'INSERT INTO event_log (record_type, record_id, event_type_id, event_type, user_name, field, old_value, new_value, comment, created_at, email_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(e.recordType, e.recordId, e.eventTypeId, e.eventType.trim(), e.user?.trim() || 'System', (e.field ?? '').trim(),
        e.oldValue ?? '', e.newValue ?? '', e.comment ?? '', new Date().toISOString(), e.emailId ?? 0);
  }

  completeEmailAudit(id: number): void {
    this.db.exec('BEGIN');
    try {
      const row = this.db.prepare("SELECT payload FROM pam_email_outbox WHERE id = ? AND state = 'sent'").get(id) as
        | { payload: string }
        | undefined;
      if (row) {
        const payload = JSON.parse(row.payload);
        if (payload.kind === 'paymentRequest') {
          // AB#ST-010, criterion 1: a payment request email is completed with its attachments and history event.
          const attachments = ((payload.attachments ?? []) as { filename: string; contentType: string; contentBase64: string }[]).map(
            (a) => ({ filename: a.filename, contentType: a.contentType, content: Buffer.from(a.contentBase64, 'base64') })
          );
          this.insertPaymentRequestEmail(payload.ref, payload, payload.actor ?? '', payload.sentAt, attachments);
        } else {
          this.writeEmailAudit(payload);
        }
        this.db.prepare('DELETE FROM pam_email_outbox WHERE id = ?').run(id);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  // Retries every sent email whose log/history write did not complete; returns the number completed.
  flushEmailAudits(): number {
    const rows = this.db.prepare("SELECT id FROM pam_email_outbox WHERE state = 'sent' ORDER BY id").all() as unknown as { id: number }[];
    let done = 0;
    for (const r of rows) {
      try {
        this.completeEmailAudit(r.id);
        done += 1;
      } catch {
        // stays in the outbox for the next retry
      }
    }
    return done;
  }

  protected writeEmailAudit(e: {
    grantIds: number[];
    recipient: string;
    senderName: string;
    senderEmail: string;
    to: string;
    cc: string;
    bcc: string;
    subject: string;
    body?: string;
    // AB#ST-010, criterion 1: the HTML part of the email, when it has one.
    html?: string;
    templateType: string;
    testMode: boolean;
    sentAt?: string;
    // ST-012 AC4 / ST-017 AC1: Request ID of a payment request email (empty for other emails).
    paymentRequestRef?: string;
    // AB#ST-009, criterion 1: the acting user of the email (decision user, or empty for "System").
    actor?: string;
  }): void {
    const now = e.sentAt ?? new Date().toISOString();
    {
      // ST-028 / BR-EML-03, criterion 1: sender, to, cc, bcc, subject, body, time, grant/recipient, template type.
      const sent = this.db
        .prepare(
          `INSERT INTO pam_email_sent (grant_id, recipient, sender_name, sender_email, to_addresses, cc_addresses, bcc_addresses, subject, body, body_html, template_type, test_mode, sent_at, payment_request_ref)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(e.grantIds.length === 1 ? e.grantIds[0] : null, e.recipient, e.senderName, e.senderEmail, e.to, e.cc, e.bcc,
          e.subject, e.body ?? '', e.html ?? '', e.templateType, e.testMode ? 1 : 0, now, e.paymentRequestRef ?? '');
      // AB#ST-016, criterion 3: the sent email's id is kept on its grant Sent Email events (the "View Email" link).
      const emailId = Number(sent.lastInsertRowid);
      // ST-017 AC1: Sent Email is stored in the event log for each grant (and its recipient).
      const who = e.senderEmail || e.senderName;
      for (const id of e.grantIds) {
        this.recordEvent({ recordType: 'grant', recordId: grantRecordId(id), eventTypeId: EVENT_TYPE_SENT_EMAIL,
          eventType: 'Sent Email', user: who, newValue: e.subject, comment: e.templateType, emailId });
      }
      if (e.recipient.trim() !== '') {
        this.recordEvent({ recordType: 'recipient', recordId: e.recipient, eventTypeId: EVENT_TYPE_SENT_EMAIL,
          eventType: 'Sent Email', user: who, newValue: e.subject, comment: e.templateType });
      }
      // AB#ST-009, criterion 1 (AC1): a payment request email (decision to PMS) is also a history event on its request.
      if ((e.paymentRequestRef ?? '') !== '') {
        this.recordPaymentRequestSentEvent(e.paymentRequestRef as string, emailId, e.actor, e.subject, e.templateType);
      }
    }
  }

  // AB#ST-039, criterion 1 (TR-ARC-03): a read-only screen runs its queries in a read-only transaction. The handle is put in
  // query_only mode for the duration, so SQLite refuses any write made inside it. A nested call joins the outer read transaction.
  protected readDepth = 0;

  protected readTransaction<T>(fn: () => T): T {
    if (this.readDepth > 0) return fn();
    this.db.exec('BEGIN');
    this.db.exec('PRAGMA query_only = ON');
    this.readDepth += 1;
    let ok = false;
    try {
      const result = fn();
      ok = true;
      return result;
    } finally {
      this.readDepth -= 1;
      this.db.exec('PRAGMA query_only = OFF');
      this.db.exec(ok ? 'COMMIT' : 'ROLLBACK');
    }
  }

  protected hasTable(name: string): boolean {
    return !!this.db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
  }

  protected hasColumn(table: string, column: string): boolean {
    return (this.db.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[]).some((c) => c.name === column);
  }

  // AB#PAM-11, criterion 1: adds each column the table lacks, with its definition. Table and column names are fixed in the
  // constructor (never from input); existing columns and rows are left as they are.
  protected addMissingColumns(table: string, columns: [string, string][]): void {
    const existing = new Set(
      (this.db.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[]).map((c) => String(c.name))
    );
    for (const [name, definition] of columns) {
      if (!existing.has(name)) this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
    }
  }

  close(): void {
    this.db.close();
  }

  // Columns added after the first release are read only when present (older databases); otherwise an empty value.
  protected blankIfMissing(table: string, column: string, prefix = ''): string {
    return this.hasColumn(table, column) ? `COALESCE(${prefix}${column}, '')` : "''";
  }

  // Writes the log row of a payment request email, its attachments and its "Sent Email" history event. Runs inside the
  // caller's transaction.
  protected insertPaymentRequestEmail(
    ref: string,
    e: PaymentRequestEmailLog,
    actor: string,
    sentAt: string,
    attachments: SentEmailAttachment[]
  ): void {
    const sent = this.db
      .prepare(
        `INSERT INTO pam_email_sent (grant_id, recipient, sender_name, sender_email, to_addresses, cc_addresses, bcc_addresses, subject, body, body_html, template_type, test_mode, sent_at, payment_request_ref)
         VALUES (NULL, '', ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(e.senderName, e.senderEmail, e.to.join('; '), e.cc.join('; '), e.subject, e.body, e.html ?? '', e.templateType,
        e.testMode ? 1 : 0, sentAt, ref);
    const emailId = Number(sent.lastInsertRowid);
    // AB#ST-010, criterion 1 (NFR-AUD-02): each attachment is kept with the sent email (filename, content type and bytes).
    const insertAttachment = this.db.prepare(
      'INSERT INTO pam_email_sent_attachment (email_sent_id, file_name, content_type, size_bytes, content) VALUES (?, ?, ?, ?, ?)'
    );
    for (const a of attachments) {
      insertAttachment.run(emailId, a.filename, a.contentType, a.content.byteLength, a.content);
    }
    this.recordPaymentRequestSentEvent(ref, emailId, actor, e.subject, e.templateType);
  }

  // AB#ST-009, criterion 1 (NFR-AUD-01) / AB#ST-012 AC4: a "Sent Email" event on a payment request (record = its Request ID).
  protected recordPaymentRequestSentEvent(requestRef: string, emailId: number, actor: string | undefined, subject: string, templateType: string): void {
    this.recordEvent({ recordType: 'paymentRequest', recordId: requestRef, eventTypeId: EVENT_TYPE_SENT_EMAIL,
      eventType: 'Sent Email', user: actor ?? '', field: 'Email', oldValue: '', newValue: subject, comment: templateType, emailId });
  }

  // Persists the split for rows written without first/last name (e.g. seeded after construction).
  protected backfillNames(): void {
    const unsplit = this.db
      .prepare("SELECT id, name FROM contact WHERE first_name = '' AND last_name = '' AND name <> ''")
      .all() as unknown as { id: number; name: string }[];
    const setSplit = this.db.prepare('UPDATE contact SET first_name = ?, last_name = ? WHERE id = ?');
    for (const r of unsplit) {
      const s = splitName(r.name);
      setSplit.run(s.firstName, s.lastName, r.id);
    }
  }
}
