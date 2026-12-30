import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { claimOutboxEntry, expireWaitingEmails, retryPendingDecisionEmails } from '../dist/mpaDecision/outbox.js';

function makeDb(t) {
  const dir = mkdtempSync(join(tmpdir(), 'r71-outbox-'));
  const path = join(dir, 'test.sqlite');
  const db = new DatabaseSync(path);
  db.exec(`CREATE TABLE pam_email_outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    payload TEXT NOT NULL,
    state TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`);
  db.close();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return path;
}

function insertEntry(path, payload, createdAt) {
  const db = new DatabaseSync(path);
  try {
    const result = db.prepare("INSERT INTO pam_email_outbox (payload, state, created_at) VALUES (?, 'pending', ?)")
      .run(JSON.stringify(payload), createdAt);
    return Number(result.lastInsertRowid);
  } finally {
    db.close();
  }
}

test('AC1: retry sends a pending assignment email with the supplied mailer', async (t) => {
  const path = makeDb(t);
  const now = new Date('2026-01-01T12:00:00.000Z');
  insertEntry(path, {
    kind: 'paymentRequest', ref: 'PA-00000001-20260101', senderName: 'PAM', senderEmail: 'pam@example.test',
    to: ['assigned@example.test'], cc: [], subject: 'Payment Request Assignment', body: 'Assignment notice',
    templateType: 'Payment Request Assignment', testMode: false, sentAt: now.toISOString(), attachments: [],
  }, now.toISOString());

  let delivered;
  await retryPendingDecisionEmails(path, async (mail) => { delivered = mail; }, {
    PAM_DEPLOYMENT_ENVIRONMENT: 'production',
    PAM_MPA_TEST_RECIPIENTS: 'qa@example.test',
  });
  assert.ok(delivered, 'the pending assignment email is passed to the mailer');
  assert.match(delivered.subject, /Assignment/);
  assert.ok(delivered.to.length > 0);
});

test('AC2: only one overlapping run can claim a pending entry', (t) => {
  const path = makeDb(t);
  const now = new Date('2026-01-01T12:00:00.000Z');
  const id = insertEntry(path, { kind: 'paymentRequest' }, now.toISOString());
  assert.equal(claimOutboxEntry(path, id, now), true);
  assert.equal(claimOutboxEntry(path, id, now), false);
});

test('AC3: a waiting email is Failed at the 24-hour first-attempt boundary', (t) => {
  const path = makeDb(t);
  const firstAttempt = new Date('2026-01-01T12:00:00.000Z');
  const id = insertEntry(path, { kind: 'paymentRequest' }, firstAttempt.toISOString());
  assert.equal(claimOutboxEntry(path, id, firstAttempt), true);

  const atBoundary = new Date(firstAttempt.getTime() + 24 * 60 * 60 * 1000);
  assert.equal(expireWaitingEmails(path, atBoundary), 1);
  const db = new DatabaseSync(path);
  try {
    const row = db.prepare('SELECT state FROM pam_email_outbox WHERE id = ?').get(id);
    assert.equal(row.state, 'failed');
  } finally {
    db.close();
  }
});
