import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import {
  addPaymentReviewInbox,
  inboxId,
  listAddableGrantPrograms,
  readPaymentReviewInboxes,
  removePaymentReviewInbox,
  validateInboxEmail,
} from '../dist/paymentReviewInbox.js';

test('inbox email validation rejects invalid addresses and addresses outside the configured domain', () => {
  assert.notEqual(validateInboxEmail('not-an-email', 'acf.gov'), null);
  assert.notEqual(validateInboxEmail('inbox@other.gov', 'acf.gov'), null);
  assert.notEqual(validateInboxEmail('inbox@acf.gov', ''), null);
  assert.equal(validateInboxEmail('inbox@acf.gov', 'acf.gov'), null);
});

test('inbox add, remove, and re-add preserve one row and log each change', () => {
  const dir = mkdtempSync(join(tmpdir(), 'payment-review-inbox-'));
  const dbPath = join(dir, 'pam.db');
  const actor = { name: 'Test User', email: 'user@acf.gov' };
  const addedAt = new Date('2026-01-02T03:04:05.000Z');
  try {
    const db = new DatabaseSync(dbPath);
    db.exec('CREATE TABLE grant_record (grant_program TEXT NOT NULL)');
    db.prepare('INSERT INTO grant_record (grant_program) VALUES (?)').run('Program A');
    db.prepare('INSERT INTO grant_record (grant_program) VALUES (?)').run('Program B');
    db.close();

    assert.deepEqual(listAddableGrantPrograms(dbPath), ['Program A', 'Program B']);
    const id = inboxId('Program A', 'inbox@acf.gov');
    assert.deepEqual(
      addPaymentReviewInbox(dbPath, { grantProgram: 'Program A', email: 'inbox@acf.gov' }, actor, 'acf.gov', addedAt),
      { ok: true }
    );
    assert.deepEqual(listAddableGrantPrograms(dbPath), ['Program B']);
    assert.deepEqual(readPaymentReviewInboxes(dbPath), [
      { id, grantProgram: 'Program A', email: 'inbox@acf.gov' },
    ]);

    assert.deepEqual(removePaymentReviewInbox(dbPath, id, actor, new Date('2026-01-03T03:04:05.000Z')), { ok: true });
    assert.deepEqual(listAddableGrantPrograms(dbPath), ['Program A', 'Program B']);
    assert.deepEqual(
      addPaymentReviewInbox(dbPath, { grantProgram: 'Program A', email: 'inbox@acf.gov' }, actor, 'acf.gov', new Date('2026-01-04T03:04:05.000Z')),
      { ok: true }
    );

    const check = new DatabaseSync(dbPath);
    const rows = check.prepare('SELECT id, active FROM payment_review_inbox').all()
      .map((row) => ({ id: row.id, active: Number(row.active) }));
    const logs = check.prepare('SELECT action, actor_name, actor_email, changed_at FROM payment_review_inbox_log ORDER BY id').all()
      .map((row) => ({ action: row.action, actorName: row.actor_name, actorEmail: row.actor_email, changedAt: row.changed_at }));
    check.close();

    assert.deepEqual(rows, [{ id, active: 1 }]);
    assert.deepEqual(logs, [
      { action: 'Added', actorName: actor.name, actorEmail: actor.email, changedAt: addedAt.toISOString() },
      { action: 'Removed', actorName: actor.name, actorEmail: actor.email, changedAt: '2026-01-03T03:04:05.000Z' },
      { action: 'Re-added', actorName: actor.name, actorEmail: actor.email, changedAt: '2026-01-04T03:04:05.000Z' },
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
