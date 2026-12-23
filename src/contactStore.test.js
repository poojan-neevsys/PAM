import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ContactStore } from '../dist/contactStore.js';

function withStore(run) {
  const store = new ContactStore(':memory:');
  try {
    run(store);
  } finally {
    store.db.close();
  }
}

function addGrant(store, { fain, recipient, status = 'ACTIVE', region = 'Region 1' }) {
  const result = store.db
    .prepare(
      'INSERT INTO grant_record (fain, status, recipient, region, grant_program, program_office) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(fain, status, recipient, region, 'Program 1', 'Office 1');
  return Number(result.lastInsertRowid);
}

// BR-ASG-01: an assignment is active when it has started; one with no dates is not.
function addAssignment(store, grantId, role, name, startDate = '2020-01-01') {
  store.db
    .prepare('INSERT INTO grant_assignment (grant_id, role, name, start_date) VALUES (?, ?, ?, ?)')
    .run(grantId, role, name, startDate);
}

test('listRecipients excludes recipients with only CLOSED grants and aggregates sorted unique role names', () => {
  withStore((store) => {
    const first = addGrant(store, { fain: 'FAIN-1', recipient: 'Alpha' });
    addGrant(store, { fain: 'FAIN-2', recipient: 'Alpha' });
    addGrant(store, { fain: 'FAIN-3', recipient: 'Closed Only', status: ' closed ' });
    addAssignment(store, first, 'GMS', 'Zoe');
    addAssignment(store, first, 'GMS', 'Alice');
    addAssignment(store, first, 'GMS', 'Alice');
    addAssignment(store, first, 'GMS', 'Undated', '');

    const rows = store.listRecipients();
    assert.deepEqual(rows.map((row) => ({ name: row.name, activeGrants: row.activeGrants })), [
      { name: 'Alpha', activeGrants: 2 },
    ]);
    assert.deepEqual(rows[0].people.GMS, ['Alice', 'Zoe']);
  });
});

test('listRecipients applies the recipient and grant filters', () => {
  withStore((store) => {
    addGrant(store, { fain: 'FAIN-1', recipient: 'Alpha', region: 'North' });
    addGrant(store, { fain: 'FAIN-2', recipient: 'Beta', region: 'South' });

    const rows = store.listRecipients({ recipient: 'alp', region: 'North' });
    assert.deepEqual(rows.map((row) => row.name), ['Alpha']);
  });
});

test('listRecipientAssignments returns active grant assignments grouped by FAIN', () => {
  withStore((store) => {
    const active = addGrant(store, { fain: 'FAIN-1', recipient: 'Alpha' });
    addGrant(store, { fain: 'FAIN-2', recipient: 'Alpha', status: 'CLOSED' });
    addAssignment(store, active, 'GMS', 'Alice');
    addAssignment(store, active, 'GMS', 'Undated', '');

    const groups = store.listRecipientAssignments('Alpha');
    assert.deepEqual(
      groups.map((group) => ({ fain: group.fain, names: group.assignments.map((assignment) => assignment.name) })),
      [{ fain: 'FAIN-1', names: ['Alice'] }]
    );
  });
});
