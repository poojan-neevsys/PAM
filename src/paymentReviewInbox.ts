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

// AB#PAM-14, G-MGT-47 (SET; A05 "Only government email addresses are allowed as owners"): the owner email domain is the setting
// pam.mpa.inbox.allowedDomain = acf.hhs.gov. Its configuration name is PAM_MPA_INBOX_ALLOWED_DOMAIN. The fallback is acf.hhs.gov.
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

// AB#PAM-14, G-MGT-47 / AC7: owner emails must be in pam.mpa.inbox.allowedDomain (PAM_MPA_INBOX_ALLOWED_DOMAIN; lower case,
// no leading @). The route passes this domain to saveGrantProgramInboxes, which refuses any other domain.
export function readInboxEmailDomain(env: Record<string, string | undefined> = process.env): string {
  const domain = (env.PAM_MPA_INBOX_ALLOWED_DOMAIN ?? '').trim().replace(/^@/, '').toLowerCase();
  return domain === '' ? INBOX_DEFAULT_DOMAIN : domain;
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
        'SELECT id, grant_program AS grantProgram, email FROM payment_review_inbox WHERE active = 1 ORDER BY grant_program, email COLLATE NOCASE'
      )
      .all() as unknown as PaymentReviewInbox[];
    return rows.map((r) => ({ id: r.id, grantProgram: r.grantProgram, email: r.email }));
  });
}

// AB#PAM-14, G-MGT-40 / AC4: the grant program codes keyed by program name. The grant data holds the plain name; the code is
// taken from the grant-program reference list, whose values are "CODE - NAME". Values without " - " are skipped.
export function grantProgramCodesByName(values: readonly string[]): Map<string, string> {
  const codes = new Map<string, string>();
  for (const value of values) {
    const at = value.indexOf(' - ');
    if (at <= 0) continue;
    const code = value.slice(0, at).trim();
    const name = value.slice(at + 3).trim();
    if (code !== '' && name !== '' && !codes.has(name)) codes.set(name, code);
  }
  return codes;
}

// AB#P-12b, criteria 1 and 4 (FR-GRID-03): the All Payment Review Inboxes grid is paged in SQL. The keyword is matched in
// SQL against the grant program and the emails; programs are sorted and counted in SQL, and only the programs of one page
// are read. The whole table is never loaded.
export const INBOX_GRID_MAX_PAGE_SIZE = 100;

// Escapes LIKE wildcards so a keyword is matched as text.
function likeContains(query: string): string {
  return `%${query.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
}

// AB#R-75, criteria 1-3: the GRANT PROGRAM filter is a checklist, so the picked program names are matched exactly (IN list).
// The filter is trimmed, empty values are dropped, duplicates removed and at most 100 names are used. An empty list = not applied.
function programFilterList(program: string | string[]): string[] {
  const values = typeof program === 'string' ? [program] : program;
  const names = values.map((p) => p.trim().slice(0, 200)).filter((p) => p !== '');
  return [...new Set(names)].slice(0, 100);
}

// The GRANT PROGRAM clause of the matched-programs query and its parameters.
function programClause(programs: string[]): { sql: string; params: string[] } {
  if (programs.length === 0) return { sql: '', params: [] };
  return { sql: `AND grant_program IN (${programs.map(() => '?').join(', ')})`, params: programs };
}

// The active grant programs matching the keyword and the GRANT PROGRAM filter (all, when each is empty).
// Parameters: keyword, pattern, pattern, then the program names of the filter.
function matchedProgramsQuery(programs: string[]): { sql: string; params: string[] } {
  const clause = programClause(programs);
  return {
    sql: `SELECT grant_program FROM payment_review_inbox WHERE active = 1
    AND (? = '' OR grant_program LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\')
    ${clause.sql}
    GROUP BY grant_program`,
    params: clause.params,
  };
}

// AB#R-75, criterion 1: the GRANT PROGRAM choices, "CODE - NAME" in uppercase, sorted A to Z. Built from the grant-program
// reference list (values "CODE - NAME"); values without " - " are skipped and each name is listed once.
export function grantProgramFilterOptions(values: readonly string[]): { value: string; label: string }[] {
  const options = new Map<string, { value: string; label: string }>();
  for (const value of values) {
    const at = value.indexOf(' - ');
    if (at <= 0) continue;
    const code = value.slice(0, at).trim();
    const name = value.slice(at + 3).trim();
    if (code === '' || name === '' || options.has(name)) continue;
    options.set(name, { value: name, label: `${code} - ${name}`.toUpperCase() });
  }
  return [...options.values()].sort((a, b) => a.label.localeCompare(b.label));
}

// AB#P-12b, criterion 4: the number of grant programs in the grid for a keyword (drives the paging).
export function countPaymentReviewInboxGroups(dbPath: string, query = '', program: string | string[] = []): number {
  const keyword = query.trim().slice(0, 100);
  const pattern = likeContains(keyword);
  const matched = matchedProgramsQuery(programFilterList(program));
  return inTransaction(dbPath, (db) => {
    const row = db
      .prepare(`SELECT COUNT(*) AS n FROM (${matched.sql})`)
      .get(keyword, pattern, pattern, ...matched.params) as unknown as { n: number };
    return Number(row.n);
  });
}

// Groups (one per grant program) for the given programs, in program and email order. Last Updated By and On come from
// the newest change logged for any inbox of that program. At most one page of programs is passed in.
function readGroupsForPrograms(db: DatabaseSync, programs: string[]): PaymentReviewInboxGroup[] {
  if (programs.length === 0) return [];
  const marks = programs.map(() => '?').join(', ');
  const rows = db
    .prepare(
      `SELECT grant_program AS grantProgram, email FROM payment_review_inbox WHERE active = 1
       AND grant_program IN (${marks}) ORDER BY grant_program, email COLLATE NOCASE`
    )
    .all(...programs) as unknown as { grantProgram: string; email: string }[];
  // The newest log entry (highest id) of each program.
  const changes = db
    .prepare(
      `SELECT i.grant_program AS grantProgram, l.actor_name AS actorName, l.changed_at AS changedAt
       FROM payment_review_inbox_log l JOIN payment_review_inbox i ON i.id = l.inbox_id
       WHERE l.id IN (
         SELECT MAX(l2.id) FROM payment_review_inbox_log l2 JOIN payment_review_inbox i2 ON i2.id = l2.inbox_id
         WHERE i2.grant_program IN (${marks}) GROUP BY i2.grant_program
       )`
    )
    .all(...programs) as unknown as { grantProgram: string; actorName: string; changedAt: string }[];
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
}

// AB#P-12b, criteria 1 and 4: one page of the All Payment Review Inboxes grid (start = zero-based first program, size rows).
export function readPaymentReviewInboxGroups(
  dbPath: string,
  query = '',
  start = 0,
  size = 20,
  program: string | string[] = []
): PaymentReviewInboxGroup[] {
  const keyword = query.trim().slice(0, 100);
  const pattern = likeContains(keyword);
  const matched = matchedProgramsQuery(programFilterList(program));
  const limit = Math.min(Math.max(1, Math.floor(size)), INBOX_GRID_MAX_PAGE_SIZE);
  const offset = Math.max(0, Math.floor(start));
  return inTransaction(dbPath, (db) => {
    const programs = (
      db
        .prepare(`${matched.sql} ORDER BY grant_program LIMIT ? OFFSET ?`)
        .all(keyword, pattern, pattern, ...matched.params, limit, offset) as unknown as { grant_program: string }[]
    ).map((r) => r.grant_program);
    return readGroupsForPrograms(db, programs);
  });
}

// AB#P-12b, criterion 2: the one grant program group the Update Inbox Address form shows (undefined when it has no active inbox).
export function readPaymentReviewInboxGroup(dbPath: string, grantProgram: string): PaymentReviewInboxGroup | undefined {
  if (grantProgram.trim() === '') return undefined;
  return inTransaction(dbPath, (db) => readGroupsForPrograms(db, [grantProgram])[0]);
}

// AB#ST-031, criterion 3 (BR-MPA-80): grant programs with no active inbox, in name order. These are the only
// programs the Add pop-up lists. The filter is done in SQL.
function eligibleGrantPrograms(db: DatabaseSync): string[] {
  const hasGrantRecord = !!db
    .prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'grant_record'")
    .get();
  if (!hasGrantRecord) return [];
  const programs = db
    .prepare(
      `SELECT DISTINCT g.grant_program AS p FROM grant_record g
       WHERE g.grant_program IS NOT NULL AND TRIM(g.grant_program) <> ''
       AND NOT EXISTS (SELECT 1 FROM payment_review_inbox i WHERE i.grant_program = g.grant_program AND i.active = 1)
       ORDER BY g.grant_program`
    )
    .all() as unknown as { p: string }[];
  return programs.map((r) => r.p);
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
