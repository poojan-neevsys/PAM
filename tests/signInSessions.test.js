const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { touchSession } = require('../dist/signIn.js');

test('touchSession creates and updates a session visible from another connection', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pam-session-'));
  const dbPath = join(dir, 'pam.db');
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  assert.equal(touchSession(dbPath, 'user@example.com', 'user@example.com', 100), undefined);
  let db = new DatabaseSync(dbPath);
  try {
    const row = db.prepare('SELECT id, user, created, last_activity FROM sessions WHERE id = ?').get('user@example.com');
    assert.equal(row.id, 'user@example.com');
    assert.equal(row.user, 'user@example.com');
    assert.equal(Number(row.created), 100);
    assert.equal(Number(row.last_activity), 100);
  } finally {
    db.close();
  }

  assert.equal(touchSession(dbPath, 'user@example.com', 'user@example.com', 200), 100);
  db = new DatabaseSync(dbPath);
  try {
    const row = db.prepare('SELECT last_activity FROM sessions WHERE id = ?').get('user@example.com');
    assert.equal(Number(row.last_activity), 200);
  } finally {
    db.close();
  }
});
