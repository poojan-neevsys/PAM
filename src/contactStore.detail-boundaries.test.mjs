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

test('getContactDetail treats start and end dates equal to today as active', () => {
  const store = storeWithRows([
    {
      role: 'AO', phone: '555-0100', source: 'PAM', startDate: '2025-06-01', endDate: '',
      fain: 'FAIN-START', pmsStatus: 'Open', recipient: 'Recipient One', programOffice: 'Office A',
    },
    {
      role: 'PI/PD', phone: '555-0100', source: 'PMS', startDate: '', endDate: '2025-06-01',
      fain: 'FAIN-END', pmsStatus: 'Open', recipient: 'Recipient One', programOffice: 'Office A',
    },
    {
      role: 'AO', phone: '555-0100', source: 'PAM', startDate: '2025-06-02', endDate: '',
      fain: 'FAIN-FUTURE', pmsStatus: 'Open', recipient: 'Recipient One', programOffice: 'Office A',
    },
  ]);

  const detail = store.getContactDetail('Contact One', 'one@example.test', 'all', '2025-06-01');
  assert.deepEqual(
    detail.assignments.map(({ fain, status }) => ({ fain, status })),
    [
      { fain: 'FAIN-END', status: 'Active' },
      { fain: 'FAIN-FUTURE', status: 'Upcoming' },
      { fain: 'FAIN-START', status: 'Active' },
    ],
  );
  assert.deepEqual(
    store.getContactDetail('Contact One', 'one@example.test', 'active', '2025-06-01').assignments.map((a) => a.fain),
    ['FAIN-END', 'FAIN-START'],
  );
});
