import assert from 'node:assert/strict';
import test from 'node:test';
import { ContactStore } from '../dist/contactStore.js';

function storeWithRows(rows) {
  const store = Object.create(ContactStore.prototype);
  store.db = {
    prepare() {
      return { all: () => rows };
    },
  };
  return store;
}

const rows = [
  {
    role: 'AO', phone: '555-0100', source: 'PAM', startDate: '2025-01-01', endDate: '',
    fain: 'FAIN-1', pmsStatus: 'Open', recipient: 'Recipient One', programOffice: 'Office A', department: 'Research',
  },
  {
    role: 'PI/PD', phone: '555-0100', source: 'PMS', startDate: '2024-01-01', endDate: '2024-12-31',
    fain: 'FAIN-2', pmsStatus: 'Closed', recipient: 'Recipient One', programOffice: 'Office B', department: 'Finance',
  },
];

test('getContactDetail filters active assignments and lists main roles only as assignments', () => {
  const store = storeWithRows(rows);
  const active = store.getContactDetail('Contact One', 'one@example.test', 'active', '2025-02-01');
  assert.deepEqual(active.assignments.map((a) => a.fain), ['FAIN-1']);
  // AB#R-40, AC4: main roles (AO and PI/PD here) are not repeated under the grant associations.
  assert.deepEqual(active.grantAssociations, []);

  const all = store.getContactDetail('Contact One', 'one@example.test', 'all', '2025-02-01');
  assert.deepEqual(all.assignments.map((a) => a.status), ['Active', 'Expired']);
  assert.deepEqual(all.recipients, ['Recipient One']);
  assert.deepEqual(all.departments, ['Finance', 'Research']);
});

test('getContactDetail returns undefined when no recipient-role assignments exist', () => {
  const store = storeWithRows([{ ...rows[0], role: 'GMS' }]);
  assert.equal(store.getContactDetail('Contact One', 'one@example.test', 'all', '2025-02-01'), undefined);
});
