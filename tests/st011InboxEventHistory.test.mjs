import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { addPaymentReviewInbox, saveGrantProgramInboxes } from '../src/paymentReviewInbox.ts';

const actor = { name: 'Ada User', email: 'ada@example.test' };
const domain = 'acf.hhs.gov';
const now = new Date('2026-01-02T03:04:05.000Z');

function withDatabase(run) {
  const dir = mkdtempSync(join(tmpdir(), 'st011-inbox-'));
  const dbPath = join(dir, 'pam.sqlite');
  try {
    const db = new DatabaseSync(dbPath);
    db.exec("CREATE TABLE grant_record (grant_program TEXT NOT NULL); INSERT INTO grant_record VALUES ('Program A')");
    db.close();
    run(dbPath);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('saving inbox additions and removals writes grant program events with actor, time, and changed values', () => {
  withDatabase((dbPath) => {
    assert.deepEqual(
      addPaymentReviewInbox(dbPath, { grantProgram: 'Program A', email: 'first@acf.hhs.gov' }, actor, domain, now),
      { ok: true }
    );
    assert.deepEqual(
      saveGrantProgramInboxes(dbPath, 'edit', { grantProgram: 'Program A', emails: ['second@acf.hhs.gov'] }, actor, domain, now),
      { ok: true }
    );

    const db = new DatabaseSync(dbPath);
    const rows = db.prepare(`SELECT record_type AS recordType, record_id AS recordId, event_type AS eventType,
      user_name AS userName, field, old_value AS oldValue, new_value AS newValue, comment, created_at AS createdAt
      FROM event_log ORDER BY id`).all().map((r) => ({
        recordType: r.recordType,
        recordId: r.recordId,
        eventType: r.eventType,
        userName: r.userName,
        field: r.field,
        oldValue: r.oldValue,
        newValue: r.newValue,
        comment: r.comment,
        createdAt: r.createdAt,
      }));
    db.close();

    assert.deepEqual(rows, [
      {
        recordType: 'grantProgram', recordId: 'Program A', eventType: 'Payment Review Inbox Created',
        userName: 'Ada User', field: 'Email', oldValue: '', newValue: 'first@acf.hhs.gov',
        comment: 'Added', createdAt: now.toISOString(),
      },
      {
        recordType: 'grantProgram', recordId: 'Program A', eventType: 'Payment Review Inbox Created',
        userName: 'Ada User', field: 'Email', oldValue: '', newValue: 'second@acf.hhs.gov',
        comment: 'Added', createdAt: now.toISOString(),
      },
      {
        recordType: 'grantProgram', recordId: 'Program A', eventType: 'Payment Review Inbox Modified',
        userName: 'Ada User', field: 'Email', oldValue: 'first@acf.hhs.gov', newValue: '',
        comment: 'Removed', createdAt: now.toISOString(),
      },
    ]);
  });
});
