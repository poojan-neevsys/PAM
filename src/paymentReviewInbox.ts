import { DatabaseSync } from 'node:sqlite';
import { EMAIL_PATTERN } from './contactStore';

// AB#ST-031 (BR-MPA-80): Payment Review Inboxes per grant program.
// One row per grant program and email; ID = grant program key + "###" + email. Removing sets the row inactive
// (active = 0); re-adding the same program and email sets it active again. Every change is logged with user and time.
// The routing (mpaRouting.ts loadProgramInboxEmails) reads this table: active rows with a start date on or before today.

export const INBOX_ID_SEPARATOR = '###';

export const INBOX_EMAIL_MESSAGE = 'Enter a valid email address in the ACF agency domain.';

export interface PaymentReviewInbox {
  id: string;
  grantProgram: string;
  email: string;
}

export interface InboxActor {
  name: string;
  email: string;
}

export type InboxChangeResult = { ok: true } | { ok: false; errors: Record<string, string> };

// BR-MPA-80: ID = grant program key + "###" + email.
export function inboxId(grantProgram: string, email: string): string {
  return `${grantProgram}${INBOX_ID_SEPARATOR}${email}`;
}

// AB#ST-031, criterion 2: the ACF agency domain comes from configuration (PAM_ACF_EMAIL_DOMAIN). Without it no
// inbox email is accepted, so the rule fails closed.
export function readInboxEmailDomain(env: Record<string, string | undefined> = process.env): string {
  return (env.PAM_ACF_EMAIL_DOMAIN ?? '').trim().toLowerCase().replace(/^@+/, '');
}

// AB#ST-031, criterion 2 (BR-MPA-80): the email must be valid and its domain must be the ACF agency domain.
export function validateInboxEmail(raw: string, domain: string): string | null {
  const email = raw.trim();
  if (email.length === 0 || email.length > 254 || !EMAIL_PATTERN.test(email)) return INBOX_EMAIL_MESSAGE;
  if (domain === '') return INBOX_EMAIL_MESSAGE;
  const emailDomain = email.slice(email.lastIndexOf('@') + 1).toLowerCase();
  if (emailDomain !== domain.toLowerCase()) return INBOX_EMAIL_MESSAGE;
  return null;
}

function ensureSchema(db: DatabaseSync): void {
  db.exec(`CREATE TABLE IF NOT EXISTS payment_review_inbox (
    id TEXT PRIMARY KEY,
    grant_program TEXT NOT NULL,
    email TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    start_date TEXT NOT NULL DEFAULT '',
    end_date TEXT NOT NULL DEFAULT ''
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS payment_review_inbox_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inbox_id TEXT NOT NULL,
    action TEXT NOT NULL,
    actor_name TEXT NOT NULL,
    actor_email TEXT NOT NULL,
    changed_at TEXT NOT NULL
  )`);
}

// Runs work in one immediate transaction; the database file is opened and closed here.
function inTransaction<T>(dbPath: string, work: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(dbPath);
  try {
    ensureSchema(db);
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work(db);
      db.exec('COMMIT');
      return result;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  } finally {
    db.close();
  }
}

function logChange(db: DatabaseSync, id: string, action: string, actor: InboxActor, now: Date): void {
  db.prepare(
    'INSERT INTO payment_review_inbox_log (inbox_id, action, actor_name, actor_email, changed_at) VALUES (?, ?, ?, ?, ?)'
  ).run(id, action, actor.name, actor.email, now.toISOString());
}

// AB#ST-031, criterion 1 (BR-MPA-80): the active inboxes, in grant program and email order.
export function readPaymentReviewInboxes(dbPath: string): PaymentReviewInbox[] {
  return inTransaction(dbPath, (db) => {
    const rows = db
      .prepare(
        'SELECT id, grant_program AS grantProgram, email FROM payment_review_inbox WHERE active = 1 ORDER BY grant_program, email'
      )
      .all() as unknown as PaymentReviewInbox[];
    return rows.map((r) => ({ id: r.id, grantProgram: r.grantProgram, email: r.email }));
  });
}

// AB#ST-031, criterion 3 (BR-MPA-80): grant programs with no active inbox, in name order. These are the only
// programs the Add pop-up lists.
function eligibleGrantPrograms(db: DatabaseSync): string[] {
  const hasGrantRecord = !!db
    .prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'grant_record'")
    .get();
  if (!hasGrantRecord) return [];
  const programs = db
    .prepare(
      "SELECT DISTINCT grant_program AS p FROM grant_record WHERE grant_program IS NOT NULL AND TRIM(grant_program) <> '' ORDER BY grant_program"
    )
    .all() as unknown as { p: string }[];
  const active = new Set(
    (
      db.prepare('SELECT DISTINCT grant_program AS p FROM payment_review_inbox WHERE active = 1').all() as unknown as {
        p: string;
      }[]
    ).map((r) => r.p)
  );
  return programs.map((r) => r.p).filter((p) => !active.has(p));
}

export function listAddableGrantPrograms(dbPath: string): string[] {
  return inTransaction(dbPath, (db) => eligibleGrantPrograms(db));
}

// AB#ST-031, criteria 1-3 (BR-MPA-80): adds an inbox. Refused unless the program has no active inbox and the email is
// valid and in the ACF agency domain (both checked again here, not only in the form). A removed row for the same
// program and email is re-activated instead of adding a second row.
export function addPaymentReviewInbox(
  dbPath: string,
  input: { grantProgram: string; email: string },
  actor: InboxActor,
  domain: string,
  now: Date = new Date()
): InboxChangeResult {
  const program = input.grantProgram.trim();
  const errors: Record<string, string> = {};
  const emailError = validateInboxEmail(input.email, domain);
  if (emailError !== null) errors.email = emailError;
  if (program === '') errors.grantProgram = 'Choose a grant program.';
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  // AB#ST-031, criterion 1 (BR-MPA-80): the ID uses the submitted email (trimmed, case kept), so ID = program + "###" + email.
  const email = input.email.trim();
  const id = inboxId(program, email);
  const today = now.toISOString().slice(0, 10);
  return inTransaction<InboxChangeResult>(dbPath, (db) => {
    if (!eligibleGrantPrograms(db).includes(program)) {
      return { ok: false, errors: { grantProgram: 'Choose a grant program that has no active inbox.' } };
    }
    const existing = db.prepare('SELECT id FROM payment_review_inbox WHERE id = ?').get(id);
    if (existing) {
      // Re-adding sets the inactive row active again; start_date is today so the routing uses it at once.
      db.prepare("UPDATE payment_review_inbox SET active = 1, start_date = ?, end_date = '' WHERE id = ?").run(today, id);
      logChange(db, id, 'Re-added', actor, now);
    } else {
      db.prepare(
        "INSERT INTO payment_review_inbox (id, grant_program, email, active, start_date, end_date) VALUES (?, ?, ?, 1, ?, '')"
      ).run(id, program, email, today);
      logChange(db, id, 'Added', actor, now);
    }
    return { ok: true };
  });
}

// AB#ST-031, criterion 4 (BR-MPA-80): removing sets the inbox inactive; the change is logged. Only an active inbox
// can be removed.
export function removePaymentReviewInbox(
  dbPath: string,
  id: string,
  actor: InboxActor,
  now: Date = new Date()
): InboxChangeResult {
  const key = id.trim();
  if (key === '') return { ok: false, errors: { form: 'Choose an inbox to remove.' } };
  return inTransaction<InboxChangeResult>(dbPath, (db) => {
    const row = db.prepare('SELECT active FROM payment_review_inbox WHERE id = ?').get(key) as unknown as
      | { active: number }
      | undefined;
    if (!row || Number(row.active) !== 1) return { ok: false, errors: { form: 'The inbox is not active.' } };
    db.prepare('UPDATE payment_review_inbox SET active = 0 WHERE id = ?').run(key);
    logChange(db, key, 'Removed', actor, now);
    return { ok: true };
  });
}
