import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { ContactStore } = require('../dist/contactStore.js');
const fixtures = [];

afterEach(() => {
  for (const fixture of fixtures.splice(0)) {
    fixture.store.close();
    rmSync(fixture.dir, { recursive: true, force: true });
  }
});

function assignmentFixture() {
  const dir = mkdtempSync(join(tmpdir(), 'fix07-assignment-'));
  const store = new ContactStore(join(dir, 'pam.db'));
  const grantId = Number(store.db.prepare(
    "INSERT INTO grant_record (fain, status, gs_module) VALUES ('FIX07-FAIN', 'O', 'MGM')"
  ).run().lastInsertRowid);
  const assignmentId = Number(store.db.prepare(
    "INSERT INTO grant_assignment (grant_id, role, name, phone, email, start_date, end_date) VALUES (?, 'GMS', 'Original Name', '555-0100', 'original@example.com', '', '')"
  ).run(grantId).lastInsertRowid);
  const fixture = { dir, store, grantId, assignmentId };
  fixtures.push(fixture);
  return fixture;
}

test('Change saves submitted assignment values and records the acting user', () => {
  const { store, grantId, assignmentId } = assignmentFixture();
  const result = store.updateGrantorAssignments(grantId, [{
    id: assignmentId,
    name: 'Updated Name',
    phone: '555-0101',
    email: 'updated@example.com',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    action: 'Change',
  }], 'Reviewer');

  assert.equal(result, null);
  const saved = store.listGrantorAssignments(grantId)[0];
  assert.equal(saved.name, 'Updated Name');
  assert.equal(saved.phone, '555-0101');
  assert.equal(saved.email, 'updated@example.com');
  assert.equal(saved.startDate, '2026-01-01');
  assert.equal(saved.endDate, '2026-12-31');
  const events = store.listEvents('grant', `g-${grantId}`, []);
  assert.equal(events.length, 1);
  assert.equal(events[0].user, 'Reviewer');
  assert.equal(events[0].oldValue.includes('Original Name'), true);
  assert.equal(events[0].newValue.includes('Updated Name'), true);
});

test('Remove deletes the assignment and records the removal', () => {
  const { store, grantId, assignmentId } = assignmentFixture();
  const result = store.updateGrantorAssignments(grantId, [{
    id: assignmentId,
    name: '',
    phone: '',
    email: '',
    startDate: '',
    endDate: '',
    action: 'Remove',
  }], 'Reviewer');

  assert.equal(result, null);
  assert.equal(store.listGrantorAssignments(grantId).length, 0);
  const events = store.listEvents('grant', `g-${grantId}`, []);
  assert.equal(events.length, 1);
  assert.equal(events[0].user, 'Reviewer');
  assert.equal(events[0].oldValue.includes('Original Name'), true);
  assert.equal(events[0].newValue, '');
});
