import test from 'node:test';
import assert from 'node:assert/strict';
import { easternToday } from '../../dist/stores/assignmentModel.js';
import { AssignmentStore } from '../../dist/stores/assignments.js';
import { ContactDataStore } from '../../dist/stores/contacts.js';

test('easternToday uses the Eastern calendar date', () => {
  assert.equal(easternToday(new Date('2024-01-01T02:00:00.000Z')), '2023-12-31');
  assert.equal(easternToday(new Date('2024-01-01T05:00:00.000Z')), '2024-01-01');
});

test('adding a recipient contact stores its start date', () => {
  let inserted;
  const store = {
    db: {
      exec() {},
      prepare(sql) {
        return { run(...args) { if (sql.includes('INSERT INTO grant_assignment')) inserted = args; } };
      },
    },
    resolveRecipient: () => 'Recipient',
    listGrantChoices: () => [{ id: 7 }],
    hasPamContactRow: () => false,
    writeGrantHistory() {},
  };
  const result = ContactDataStore.prototype.addRecipientContact.call(store, {
    name: 'Taylor Example', organization: 'Recipient', jobTitle: 'Officer', department: 'Office',
    email: 'taylor@example.org', phone: '2025550100', roles: ['AO'], portalAccess: false, comment: '',
  }, [7]);

  assert.equal(result.ok, true);
  assert.equal(inserted.at(-1), easternToday());
});

test('linking an existing undated contact stores its start date', () => {
  let updated;
  const store = {
    db: {
      exec() {},
      prepare(sql) {
        if (sql.startsWith('SELECT role, phone')) return { all: () => [{ role: 'AO', phone: '', jobTitle: '', department: '', comment: '', portal: 0 }] };
        if (sql.startsWith('SELECT id, role, start_date')) return { all: () => [{ id: 9, role: 'AO', startDate: '' }] };
        if (sql.startsWith('UPDATE grant_assignment')) return { run(...args) { updated = args; } };
        return { run() {}, all: () => [] };
      },
    },
    hasPamContactRow: () => true,
    listGrantChoices: () => [{ id: 7 }],
    writeGrantHistory() {},
  };
  const result = ContactDataStore.prototype.associateExistingContact.call(store, 'Taylor Example', 'taylor@example.org', [7]);

  assert.equal(result, 'ok');
  assert.equal(updated[2], easternToday());
});

test('grant associations include undated non-primary contacts', () => {
  const store = {
    db: {
      prepare(sql) {
        return { all: () => [
          { role: 'AO', name: 'Undated Contact', phone: '', email: 'contact@example.org', source: 'PAM' },
          { role: 'GMS', name: 'Primary Contact', phone: '', email: 'primary@example.org', source: 'PAM' },
        ] };
      },
    },
  };
  const rows = AssignmentStore.prototype.listGrantAssociationContacts.call(store, 7);
  assert.deepEqual(rows.map(({ role, name }) => ({ role, name })), [{ role: 'AO', name: 'Undated Contact' }]);
});
