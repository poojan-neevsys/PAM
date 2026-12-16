import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { readAlertColors, readReferenceList, readRequestReasons } from '../src/configTables.ts';

function makeDbPath(t) {
  const dir = mkdtempSync(join(tmpdir(), 'config-tables-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'config.sqlite');
}

test('alert color reads reflect table edits and return configured order', (t) => {
  const dbPath = makeDbPath(t);
  const seeded = readAlertColors(dbPath);
  assert.ok(seeded.length > 0);

  const db = new DatabaseSync(dbPath);
  try {
    db.prepare('UPDATE pam_config_item SET item_value = ?, sort_order = ? WHERE category = ? AND item_key = ?')
      .run('#123456', 0, 'alert_color', seeded.at(-1).alert);
  } finally {
    db.close();
  }

  const changed = readAlertColors(dbPath);
  assert.equal(changed[0].alert, seeded.at(-1).alert);
  assert.equal(changed[0].color, '#123456');
  assert.equal(changed[0].order, 0);
});

test('request reasons return active table values in configured order', (t) => {
  const dbPath = makeDbPath(t);
  readRequestReasons(dbPath);
  const db = new DatabaseSync(dbPath);
  try {
    const insert = db.prepare('INSERT INTO pam_config_item (category, list_name, item_key, item_value, sort_order, active) VALUES (?, ?, ?, ?, ?, ?)');
    insert.run('request_reason', '', 'reason-b', 'Second reason', 2, 1);
    insert.run('request_reason', '', 'reason-a', 'First reason', 1, 1);
    insert.run('request_reason', '', 'reason-c', 'Inactive reason', 3, 0);
  } finally {
    db.close();
  }

  assert.deepEqual(readRequestReasons(dbPath), ['First reason', 'Second reason']);
});

test('reference-list reads are scoped to the named list and return active values in order', (t) => {
  const dbPath = makeDbPath(t);
  readReferenceList(dbPath, 'program-status');
  const db = new DatabaseSync(dbPath);
  try {
    const insert = db.prepare('INSERT INTO pam_config_item (category, list_name, item_key, item_value, sort_order, active) VALUES (?, ?, ?, ?, ?, ?)');
    insert.run('reference_list', 'program-status', 'closed', 'Closed', 2, 1);
    insert.run('reference_list', 'program-status', 'active', 'Active', 1, 1);
    insert.run('reference_list', 'program-status', 'hidden', 'Hidden', 3, 0);
    insert.run('reference_list', 'other-list', 'other', 'Other list value', 1, 1);
  } finally {
    db.close();
  }

  assert.deepEqual(readReferenceList(dbPath, 'program-status'), ['Active', 'Closed']);
  assert.deepEqual(readReferenceList(dbPath, '   '), []);
});
