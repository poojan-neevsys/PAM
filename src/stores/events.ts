import { EVENT_TYPE_ADD_NOTE, EXCLUDED_GRANT_EVENTS, EXCLUDED_RECIPIENT_EVENTS, EventLogEntry, EventRecordType, GrantActivityEntry, GrantNoteRecord, grantRecordId } from './eventModel';
import { GrantStore } from './grants';

// Event log, grant history, PAM notes and write-back errors.
export class EventStore extends GrantStore {
  // AB#ST-016, criterion 3 (FR-HIS-01): the latest history events of a grant, newest first, with the excluded grant event
  // types left out. Each entry carries the id of its sent email (0 when none), for the "View Email" link.
  listGrantActivity(grantId: number, limit: number): GrantActivityEntry[] {
    // AB#ST-016, criterion 3: grant events are keyed "g-<id>" or by the bare number (both are read); newest timestamp first,
    // the row id breaks ties so the order is deterministic.
    const rows = this.db
      .prepare(
        `SELECT event_type_id AS eventTypeId, event_type AS eventType, user_name AS user, field, old_value AS oldValue,
                new_value AS newValue, comment, created_at AS createdAt, email_id AS emailId
         FROM event_log WHERE record_type = 'grant' AND record_id IN (?, ?) ORDER BY created_at DESC, id DESC`
      )
      .all(grantRecordId(grantId), String(grantId)) as unknown as GrantActivityEntry[];
    return rows
      .filter((r) => !EXCLUDED_GRANT_EVENTS.includes(Number(r.eventTypeId)))
      .slice(0, Math.max(0, limit))
      .map((r) => ({ ...r, emailId: Number(r.emailId ?? 0) }));
  }

  // AB#PAM-10, criterion 1 (FR-GDP-02): the PAM notes of a grant (grant_note), newest first. One page is read in SQL (LIMIT and
  // OFFSET), so a grant with many notes never loads them all. Values are bound parameters. Use countGrantNotes for the total.
  // AB#PAM-10, round 3 (correctness): notes beyond the first page are reachable through the offset, not dropped.
  listGrantNotes(grantId: number, limit: number, offset = 0): GrantNoteRecord[] {
    const rows = this.db
      .prepare(
        'SELECT id, tag, note AS text, created_by AS createdBy, created_at AS createdAt FROM grant_note WHERE grant_id = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?'
      )
      .all(grantId, Math.max(0, Math.trunc(limit)), Math.max(0, Math.trunc(offset))) as unknown as GrantNoteRecord[];
    return rows.map((r) => ({
      id: Number(r.id),
      tag: String(r.tag ?? ''),
      text: String(r.text ?? ''),
      createdBy: String(r.createdBy ?? ''),
      createdAt: String(r.createdAt ?? ''),
    }));
  }

  // The notes of a payment request (payment_request_note), by its numeric ID, newest first.
  listPaymentRequestNotes(requestId: number): { createdBy: string; createdAt: string; text: string }[] {
    return this.db
      .prepare(
        'SELECT created_by AS createdBy, created_at AS createdAt, note AS text FROM payment_request_note WHERE request_id = ? ORDER BY created_at DESC, id DESC'
      )
      .all(requestId) as unknown as { createdBy: string; createdAt: string; text: string }[];
  }

  // AB#PAM-10, round 3 (correctness): the number of PAM notes of a grant, so the notes pager can show the total.
  countGrantNotes(grantId: number): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS n FROM grant_note WHERE grant_id = ?')
      .get(grantId) as unknown as { n: number } | undefined;
    return Number(row?.n ?? 0);
  }

  // AB#R-81, criterion 2: the PAM notes of a recipient (recipient_note, keyed by UEI), newest first, one page at a time.
  // Task fields (due date and status) are null for a plain note. Values are bound parameters.
  listRecipientNotes(
    uei: string,
    limit: number,
    offset = 0
  ): { id: number; tag: string; text: string; createdBy: string; createdAt: string; taskDueDate: string; taskStatus: string }[] {
    const rows = this.db
      .prepare(
        'SELECT id, tag, note AS text, created_by AS createdBy, created_at AS createdAt, task_due_date AS taskDueDate, task_status AS taskStatus FROM recipient_note WHERE uei = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?'
      )
      .all(uei, Math.max(0, Math.trunc(limit)), Math.max(0, Math.trunc(offset))) as unknown as {
      id: number; tag: string; text: string; createdBy: string; createdAt: string; taskDueDate: string; taskStatus: string;
    }[];
    return rows.map((r) => ({
      id: Number(r.id),
      tag: String(r.tag ?? ''),
      text: String(r.text ?? ''),
      createdBy: String(r.createdBy ?? ''),
      createdAt: String(r.createdAt ?? ''),
      taskDueDate: String(r.taskDueDate ?? ''),
      taskStatus: String(r.taskStatus ?? ''),
    }));
  }

  // AB#R-81, criterion 2: the number of PAM notes of a recipient, for the notes total.
  countRecipientNotes(uei: string): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS n FROM recipient_note WHERE uei = ?')
      .get(uei) as unknown as { n: number } | undefined;
    return Number(row?.n ?? 0);
  }

  // AB#R-81, criterion 4: adds a PAM note to a recipient. A note with a due date is a task and gets status "Open";
  // a plain note has no task fields. Author is the signed-in user (lower-cased), time is now (ISO).
  addRecipientNote(userEmail: string, uei: string, note: string, tag: string, taskDueDate: string | null): void {
    const now = new Date().toISOString();
    const isTask = taskDueDate !== null && taskDueDate !== '';
    this.db
      .prepare('INSERT INTO recipient_note (uei, note, tag, created_by, created_at, task_due_date, task_status) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(uei, note, tag, userEmail.trim().toLowerCase(), now, isTask ? taskDueDate : null, isTask ? 'Open' : null);
  }

  // ST-017 AC2: events of a record for its History tab; excluded event type ids are left out.
  // Grants and recipients default to the pam.history.* settings; payment requests show everything.
  listEvents(
    recordType: EventRecordType,
    recordId: string,
    excludedTypeIds?: readonly number[]
  ): EventLogEntry[] {
    const excluded = excludedTypeIds ??
      (recordType === 'grant' ? EXCLUDED_GRANT_EVENTS : recordType === 'recipient' ? EXCLUDED_RECIPIENT_EVENTS : []);
    const rows = this.db
      .prepare(
        `SELECT record_type AS recordType, record_id AS recordId, event_type_id AS eventTypeId, event_type AS eventType,
                user_name AS user, field AS field, old_value AS oldValue, new_value AS newValue, comment, created_at AS createdAt
         FROM event_log WHERE record_type = ? AND record_id = ? ORDER BY id`
      )
      .all(recordType, recordId) as unknown as EventLogEntry[];
    return rows.filter((r) => !excluded.includes(r.eventTypeId));
  }

  // ST-016 AC1: writeback error log entry for one failed upstream attempt.
  // AB#ST-059, TR-INT-05 (AC2): the error is also written to UPV2_ADMIN_WRITEBACK_ERROR_LOG, the admin writeback error log named
  // by the requirement. The table is created here when it is missing. The existing writeback_error_log table is still written.
  logWritebackError(grantId: number, attempt: number, message: string): void {
    const createdAt = new Date().toISOString();
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS UPV2_ADMIN_WRITEBACK_ERROR_LOG (ID INTEGER PRIMARY KEY AUTOINCREMENT, GRANT_ID INTEGER NOT NULL, ATTEMPT INTEGER NOT NULL, MESSAGE TEXT NOT NULL, CREATED_AT TEXT NOT NULL)'
    );
    this.db
      .prepare('INSERT INTO UPV2_ADMIN_WRITEBACK_ERROR_LOG (GRANT_ID, ATTEMPT, MESSAGE, CREATED_AT) VALUES (?, ?, ?, ?)')
      .run(grantId, attempt, message, createdAt);
    this.db
      .prepare('INSERT INTO writeback_error_log (grant_id, attempt, message, created_at) VALUES (?, ?, ?, ?)')
      .run(grantId, attempt, message, createdAt);
  }

  listWritebackErrors(): { grantId: number; attempt: number; message: string }[] {
    return this.db
      .prepare('SELECT grant_id AS grantId, attempt, message FROM writeback_error_log ORDER BY id')
      .all() as unknown as { grantId: number; attempt: number; message: string }[];
  }

  // AB#ST-009, criterion 1 (NFR-AUD-01): one grant history row with its user (empty actor: "System"), time, changed field,
  // old value and new value. Parameterized.
  protected writeGrantHistory(
    grantId: number,
    event: string,
    createdAt: string,
    actor: string,
    field: string,
    oldValue: string,
    newValue: string
  ): void {
    this.db
      .prepare('INSERT INTO grant_history (grant_id, event, created_at, user_name, field, old_value, new_value) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(grantId, event, createdAt, actor.trim() || 'System', field, oldValue, newValue);
  }

  // Home dashboard: adds a PAM note to each selected grant that is assigned to the user; returns the count noted.
  addPamNote(userEmail: string, grantIds: number[], note: string, tag: string): number {
    const allowed = new Set(this.listAssignedGrants(userEmail).map((g) => g.id));
    return this.addPamNoteToGrants(userEmail, grantIds.filter((id) => allowed.has(id)), note, tag);
  }

  // AB#PAM-24, R-83 criterion 3 (AC3): adds one PAM note to each given grant, with no assignment filter (the Grants page lists
  // every grant). Only ids the caller has already limited to the grants listed are passed in. Returns the count noted.
  addPamNoteToGrants(userEmail: string, grantIds: number[], note: string, tag: string): number {
    const ids = [...new Set(grantIds)];
    if (ids.length === 0) return 0;
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      const ins = this.db.prepare('INSERT INTO grant_note (grant_id, note, tag, created_by, created_at) VALUES (?, ?, ?, ?, ?)');
      for (const id of ids) {
        ins.run(id, note, tag, userEmail.trim().toLowerCase(), now);
        // ST-017 AC1: note events go to the event log (type 1, hidden from the grant History tab by AC2).
        this.recordEvent({ recordType: 'grant', recordId: grantRecordId(id), eventTypeId: EVENT_TYPE_ADD_NOTE,
          eventType: 'Add Note', user: userEmail.trim().toLowerCase(), newValue: note, comment: tag });
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return ids.length;
  }

  // ST-017 AC2: History tab of a grant = legacy history rows plus event-log events, minus excluded event types.
  listGrantHistory(grantId: number): { event: string; createdAt: string }[] {
    // Legacy rows written before the event log for note events (types 1-3, excluded by AC2) stay hidden.
    const legacyNote = /^(PAM Note Added|Note Added|Note Edited|Note Deleted|Add Note|Edit Note|Delete Note)\b/i;
    const legacy = (this.db
      .prepare('SELECT event, created_at AS createdAt FROM grant_history WHERE grant_id = ? ORDER BY id')
      .all(grantId) as unknown as { event: string; createdAt: string }[])
      .filter((r) => !legacyNote.test(r.event.trim()));
    const events = [...this.listEvents('grant', String(grantId)), ...this.listEvents('grant', grantRecordId(grantId))].map((e) => ({ event: e.eventType, createdAt: e.createdAt }));
    return [...legacy, ...events].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  }
}
