import assert from 'node:assert/strict';
import test from 'node:test';
import { ContactStore } from '../dist/contactStore.js';

test('listContacts applies active dates, all scope, and source filters', () => {
  const store = new ContactStore(':memory:');
  try {
    const grant = store.db.prepare(
      `INSERT INTO grant_record (fain, status, region, grant_program, program_office, recipient, portfolio)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run('F-1', 'OPEN', 'West', 'Program A', 'Office A', 'Recipient A', 'Portfolio A');
    const addAssignment = store.db.prepare(
      `INSERT INTO grant_assignment (grant_id, role, name, phone, email, start_date, end_date, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    addAssignment.run(Number(grant.lastInsertRowid), 'GMS', 'Active Person', '', 'active@example.test', '', '2026-01-15', 'PMS');
    addAssignment.run(Number(grant.lastInsertRowid), 'GMS', 'Expired Person', '', 'expired@example.test', '', '2026-01-14', 'PAM');

    const active = store.listContacts({}, 'active', '2026-01-15');
    const all = store.listContacts({}, 'all', '2026-01-15');
    const sourceFiltered = store.listContacts({ source: 'pms' }, 'all', '2026-01-15');

    assert.deepEqual(active.rows.map((row) => row.name), ['Active Person']);
    assert.deepEqual(all.rows.map((row) => row.name), ['Active Person', 'Expired Person']);
    assert.deepEqual(sourceFiltered.rows.map((row) => row.name), ['Active Person']);
    assert.equal(active.stats.totalGrantorContacts, 1);
    assert.deepEqual(active.sourceBreakdown.map(({ source, count }) => [source, count]), [['PMS', 1]]);
  } finally {
    store.db.close();
  }
});
