import assert from 'node:assert/strict';
import test from 'node:test';
import { displayContactName, isSystemIdName } from '../dist/stores/contactModel.js';
import { sortContactRows, ContactDataStore } from '../dist/stores/contacts.js';

test('system-id names display the email or an empty value', () => {
  assert.equal(isSystemIdName('###pam###16ceee84-abcd'), true);
  assert.equal(isSystemIdName('pam-16ceee84-abcd'), true);
  assert.equal(displayContactName('###pam###16ceee84-abcd', ' person@example.gov '), 'person@example.gov');
  assert.equal(displayContactName('pam-16ceee84-abcd', ''), '');
  assert.equal(displayContactName('Ada Lovelace', 'ada@example.gov'), 'Ada Lovelace');
});

test('system-id names sort last in either Name direction', () => {
  const rows = [
    { name: 'pam-16ceee84-id' },
    { name: 'Zoe' },
    { name: '###pam###16ceee84-id' },
    { name: 'Ada' },
  ];
  assert.deepEqual(sortContactRows(rows, { key: 'name', dir: 'asc' }).map((row) => row.name), [
    'Ada', 'Zoe', 'pam-16ceee84-id', '###pam###16ceee84-id',
  ]);
  assert.deepEqual(sortContactRows(rows, { key: 'name', dir: 'desc' }).map((row) => row.name), [
    'Zoe', 'Ada', 'pam-16ceee84-id', '###pam###16ceee84-id',
  ]);
});

test('source breakdown counts each distinct non-empty source once per contact and sorts largest first', () => {
  const contacts = [
    { name: 'First', phone: '', email: 'first@example.gov', source: 'A, B, A', jobTitle: '', organization: 'Org', storedType: 'Recipient', isActive: 1 },
    { name: 'Second', phone: '', email: 'second@example.gov', source: 'A', jobTitle: '', organization: 'Org', storedType: 'Recipient', isActive: 1 },
    { name: 'Third', phone: '', email: 'third@example.gov', source: ' , ', jobTitle: '', organization: 'Org', storedType: 'Recipient', isActive: 1 },
  ];
  const store = Object.create(ContactDataStore.prototype);
  store.db = {
    prepare(sql) {
      return {
        all() {
          if (sql.includes('FROM grant_record')) return [];
          if (sql.includes('FROM contact ORDER BY id')) return contacts;
          if (sql.includes('FROM grant_assignment WHERE')) return [];
          throw new Error(`Unexpected query: ${sql}`);
        },
      };
    },
  };

  const result = store.listContacts();
  assert.deepEqual(result.sourceBreakdown.map(({ source, count }) => ({ source, count })), [
    { source: 'A', count: 2 },
    { source: 'B', count: 1 },
  ]);
  assert.equal(result.sourceBreakdown.some(({ source }) => source.includes(',')), false);
});
