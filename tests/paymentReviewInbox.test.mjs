import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { inboxId, saveGrantProgramInboxes } from '../src/paymentReviewInbox.ts';

const actor = { name: 'Test User', email: 'user@acf.hhs.gov' };
const domain = 'acf.hhs.gov';

function withInboxDatabase(run) {
  const dir = mkdtempSync(join(tmpdir(), 'payment-review-inbox-'));
  const dbPath = join(dir, 'inboxes.db');
  try {
    const db = new DatabaseSync(dbPath);
    db.exec('CREATE TABLE grant_record (id INTEGER PRIMARY KEY, grant_program TEXT)');
    db.prepare('INSERT INTO grant_record (grant_program) VALUES (?)').run('Program A');
    db.close();
    run(dbPath);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('saving multiple emails and editing the routing deactivates removed addresses and reactivates re-added ones', () => {
  withInboxDatabase((dbPath) => {
    const now = new Date('2026-01-02T03:04:05.000Z');
    assert.equal(
      saveGrantProgramInboxes(dbPath, 'add', {
        grantProgram: 'Program A',
        emails: ['one@acf.hhs.gov', 'two@acf.hhs.gov'],
      }, actor, domain, now).ok,
      true
    );

    assert.equal(
      saveGrantProgramInboxes(dbPath, 'edit', {
        grantProgram: 'Program A',
        emails: ['one@acf.hhs.gov'],
      }, actor, domain, now).ok,
      true
    );
    assert.equal(
      saveGrantProgramInboxes(dbPath, 'edit', {
        grantProgram: 'Program A',
        emails: ['one@acf.hhs.gov', 'two@acf.hhs.gov'],
      }, actor, domain, now).ok,
      true
    );

    const db = new DatabaseSync(dbPath);
    try {
      const rows = db.prepare('SELECT id, active FROM payment_review_inbox ORDER BY id').all()
        .map((row) => ({ id: row.id, active: Number(row.active) }));
      assert.deepEqual(rows, [
        { id: inboxId('Program A', 'one@acf.hhs.gov'), active: 1 },
        { id: inboxId('Program A', 'two@acf.hhs.gov'), active: 1 },
      ]);
      const logCount = Number(db.prepare('SELECT COUNT(*) AS count FROM payment_review_inbox_log').get().count);
      assert.equal(logCount, 4);
    } finally {
      db.close();
    }
  });
});
