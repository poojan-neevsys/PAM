import { DatabaseSync } from 'node:sqlite';

// The tests load this module directly, so it has no relative runtime imports (they need file extensions there). The values
// below are the same as in contactStore.ts (EVENT_TYPE_INBOX_CREATED, EVENT_TYPE_INBOX_MODIFIED); keep them in step.
// AB#ST-011, criterion 1 (AC4): the inbox event type ids of the grant program event history (see contactStore.ts).
const EVENT_TYPE_INBOX_CREATED = 101;
const EVENT_TYPE_INBOX_MODIFIED = 102;

// AB#ST-031 (BR-MPA-80): Payment Review Inboxes per grant program.
// One row per grant program and email; ID = grant program key + "###" + email. Removing sets the row inactive
// (active = 0); re-adding the same program and email sets it active again. Every change is logged with user and time.
// The routing (mpaRouting.ts loadProgramInboxEmails) reads this table: active rows with a start date on or before today.

export const INBOX_ID_SEPARATOR = '###';

// AB#ST-008, criterion 1 (FR-MGT-08): the ACF agency domain the inbox emails must have.
export const INBOX_DEFAULT_DOMAIN = 'acf.hhs.gov';

// AB#ST-008, criterion 1 (AC1): the message for an invalid email or an email outside the agency domain.
export function inboxEmailMessage(domain: string): string {
  return `Email must be a valid email address and have an "${domain}" domain`;
}

export const INBOX_EMAIL_MESSAGE = inboxEmailMessage(INBOX_DEFAULT_DOMAIN);

// AB#ST-008, criterion 2 (VAL-11): the message for a required field.
export const VALUE_REQUIRED_MESSAGE = 'A value is required';

export interface PaymentReviewInbox {
  id: string;
  grantProgram: string;
  email: string;
}

// AB#ST-008, criteria 1 and 4: a grant program with its active inbox addresses and the last change made to its inboxes.
export interface PaymentReviewInboxGroup {
  grantProgram: string;
  emails: string[];
  lastUpdatedBy: string;
  lastUpdatedAt: string;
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

// AB#ST-008, criterion 1 (AC1): the agency domain is fixed to acf.hhs.gov for this inbox flow. It is not read from
// configuration, so no other domain can be saved as a routing inbox.
export function readInboxEmailDomain(): string {
  return INBOX_DEFAULT_DOMAIN;
}

// AB#ST-008, criterion 4: the most Email rows one Grant Program Routing form can hold.
export const MAX_INBOX_EMAIL_ROWS = 50;

// AB#ST-009, criterion 1 (VAL-12): the local part of an inbox email. Case-insensitive; letters, digits and ' + & % _ - ,
// with single dots only between characters (no leading, trailing or doubled dot).
const INBOX_LOCAL_PART_PATTERN = /^[A-Z0-9'+&%_-]+(\.?[A-Z0-9'+&%_-]+)*$/i;

// AB#ST-031, criterion 2 (BR-MPA-80) / AB#ST-009, criteria 1-2 (VAL-12): the email must be non-empty, match the VAL-12
// local-part pattern, and have exactly the ACF agency domain (compared case-insensitively). Any failure gives the same message.
// The value is checked as submitted (not trimmed), so surrounding spaces make it invalid, as the pattern requires.
export function validateInboxEmail(raw: string, domain: string): string | null {
  const email = raw;
  const message = inboxEmailMessage(domain);
  if (email.trim().length === 0) return message;
  if (domain === '') return message;
  const at = email.lastIndexOf('@');
  if (at <= 0) return message;
  const localPart = email.slice(0, at);
  const emailDomain = email.slice(at + 1);
  if (emailDomain.toLowerCase() !== domain.toLowerCase()) return message;
  if (!INBOX_LOCAL_PART_PATTERN.test(localPart)) return message;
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
  // AB#ST-011, criterion 1 (AC4): the grant event history (the table ContactStore uses, same columns).
  db.exec(`CREATE TABLE IF NOT EXISTS event_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    record_type TEXT NOT NULL,
    record_id TEXT NOT NULL,
    event_type_id INTEGER NOT NULL,
    event_type TEXT NOT NULL,
    user_name TEXT NOT NULL DEFAULT 'System',
    field TEXT NOT NULL DEFAULT '',
    old_value TEXT NOT NULL DEFAULT '',
    new_value TEXT NOT NULL DEFAULT '',
    comment TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    email_id INTEGER NOT NULL DEFAULT 0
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

// Logs one inbox change: the inbox log, and a created or modified event in the grant program event history (AB#ST-011,
// criterion 1 / AC4). The event records who (user), when (created_at) and what changed (field Email, old and new value).
// 'Added' is a created event; 'Re-added' and 'Removed' are modified events.
function logChange(db: DatabaseSync, grantProgram: string, email: string, action: string, actor: InboxActor, now: Date): void {
  const id = inboxId(grantProgram, email);
  db.prepare(
    'INSERT INTO payment_review_inbox_log (inbox_id, action, actor_name, actor_email, changed_at) VALUES (?, ?, ?, ?, ?)'
  ).run(id, action, actor.name, actor.email, now.toISOString());
  const created = action === 'Added';
  const removed = action === 'Removed';
  const user = actor.name.trim() || actor.email.trim() || 'System';
  db.prepare(
    'INSERT INTO event_log (record_type, record_id, event_type_id, event_type, user_name, field, old_value, new_value, comment, created_at, email_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)'
  ).run(
    'grantProgram',
    grantProgram,
    created ? EVENT_TYPE_INBOX_CREATED : EVENT_TYPE_INBOX_MODIFIED,
    created ? 'Payment Review Inbox Created' : 'Payment Review Inbox Modified',
    user,
    'Email',
    removed ? email : '',
    removed ? '' : email,
    action,
    now.toISOString()
  );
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

// AB#ST-008, criteria 1 and 4 (FR-MGT-08): the All Payment Review Inboxes grid. One group per grant program with an active
// inbox, in program order; Last Updated By and On come from the newest change logged for any inbox of that program.
export function readPaymentReviewInboxGroups(dbPath: string): PaymentReviewInboxGroup[] {
  return inTransaction(dbPath, (db) => {
    const rows = db
      .prepare('SELECT grant_program AS grantProgram, email FROM payment_review_inbox WHERE active = 1 ORDER BY grant_program, email')
      .all() as unknown as { grantProgram: string; email: string }[];
    // The log is read oldest first, so the last entry kept for a program is its newest change.
    const changes = db
      .prepare(
        'SELECT i.grant_program AS grantProgram, l.actor_name AS actorName, l.changed_at AS changedAt FROM payment_review_inbox_log l JOIN payment_review_inbox i ON i.id = l.inbox_id ORDER BY l.id'
      )
      .all() as unknown as { grantProgram: string; actorName: string; changedAt: string }[];
    const lastChange = new Map<string, { actorName: string; changedAt: string }>();
    for (const c of changes) lastChange.set(c.grantProgram, { actorName: c.actorName, changedAt: c.changedAt });
    const groups = new Map<string, PaymentReviewInboxGroup>();
    for (const r of rows) {
      const group = groups.get(r.grantProgram) ?? { grantProgram: r.grantProgram, emails: [], lastUpdatedBy: '', lastUpdatedAt: '' };
      group.emails.push(r.email);
      const last = lastChange.get(r.grantProgram);
      if (last) {
        group.lastUpdatedBy = last.actorName;
        group.lastUpdatedAt = last.changedAt.slice(0, 10);
      }
      groups.set(r.grantProgram, group);
    }
    return [...groups.values()];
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
  return saveGrantProgramInboxes(dbPath, 'add', { grantProgram: input.grantProgram, emails: [input.email] }, actor, domain, now);
}

// AB#ST-008, criteria 2-5 (FR-MGT-08, PF-07, BR-MPA-12): saves the Grant Program Routing form. 'add' takes a program with no
// active inbox; 'edit' changes the emails of a program that has an active inbox. Every submitted address becomes one active
// row (ID = program + "###" + email); a removed address that is submitted again is re-activated, not duplicated; an address
// that is not submitted any more is set inactive and is no longer used for routing from this moment. Each change is logged
// with the actor and time. Errors are keyed: grantProgram, form, or email-<row index>.
export function saveGrantProgramInboxes(
  dbPath: string,
  mode: 'add' | 'edit',
  input: { grantProgram: string; emails: string[] },
  actor: InboxActor,
  domain: string,
  now: Date = new Date()
): InboxChangeResult {
  const program = input.grantProgram.trim();
  const errors: Record<string, string> = {};
  if (program === '') errors.grantProgram = VALUE_REQUIRED_MESSAGE;
  // AB#ST-008, criterion 1: every row is required and must be a valid address in the agency domain; no address is listed twice.
  const emails: string[] = [];
  const seen = new Set<string>();
  input.emails.forEach((raw, i) => {
    // AB#ST-009, criterion 1 (VAL-12): an empty row gets the same message as an invalid one; the value is validated as submitted.
    const emailError = validateInboxEmail(raw, domain);
    if (emailError !== null) {
      errors[`email-${i}`] = emailError;
      return;
    }
    const email = raw;
    const key = email.toLowerCase();
    if (seen.has(key)) {
      errors[`email-${i}`] = 'This email is already listed.';
      return;
    }
    seen.add(key);
    emails.push(email);
  });
  if (emails.length === 0 && Object.keys(errors).length === 0) errors.form = 'Enter at least one email address.';
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const today = now.toISOString().slice(0, 10);
  return inTransaction<InboxChangeResult>(dbPath, (db): InboxChangeResult => {
    const activeRows = db
      .prepare('SELECT id, email FROM payment_review_inbox WHERE grant_program = ? AND active = 1')
      .all(program) as unknown as { id: string; email: string }[];
    if (mode === 'add') {
      if (!eligibleGrantPrograms(db).includes(program)) {
        return { ok: false, errors: { grantProgram: 'Choose a grant program that has no active inbox.' } };
      }
    } else if (activeRows.length === 0) {
      return { ok: false, errors: { form: 'This grant program has no active inbox to update.' } };
    }

    const keep = new Set<string>();
    for (const email of emails) {
      const id = inboxId(program, email);
      keep.add(id);
      const row = db.prepare('SELECT active FROM payment_review_inbox WHERE id = ?').get(id) as unknown as
        | { active: number }
        | undefined;
      if (row && Number(row.active) === 1) continue;
      if (row) {
        // AB#ST-008, criterion 2: a previously removed address is re-activated, not added a second time.
        db.prepare("UPDATE payment_review_inbox SET active = 1, start_date = ?, end_date = '' WHERE id = ?").run(today, id);
        logChange(db, program, email, 'Re-added', actor, now);
      } else {
        db.prepare(
          "INSERT INTO payment_review_inbox (id, grant_program, email, active, start_date, end_date) VALUES (?, ?, ?, 1, ?, '')"
        ).run(id, program, email, today);
        logChange(db, program, email, 'Added', actor, now);
      }
    }
    // AB#ST-008, criterion 3 (BR-MPA-12): an address no longer submitted is set inactive and logged.
    for (const row of activeRows) {
      if (keep.has(row.id)) continue;
      db.prepare('UPDATE payment_review_inbox SET active = 0 WHERE id = ?').run(row.id);
      logChange(db, program, row.email, 'Removed', actor, now);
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
    const row = db.prepare('SELECT active, grant_program AS grantProgram, email FROM payment_review_inbox WHERE id = ?').get(key) as
      | unknown as { active: number; grantProgram: string; email: string }
      | undefined;
    if (!row || Number(row.active) !== 1) return { ok: false, errors: { form: 'The inbox is not active.' } };
    db.prepare('UPDATE payment_review_inbox SET active = 0 WHERE id = ?').run(key);
    logChange(db, row.grantProgram, row.email, 'Removed', actor, now);
    return { ok: true };
  });
}
