import test from 'node:test';
import assert from 'node:assert/strict';
import { ContactDataStore } from '../dist/stores/contacts.js';

test('contact detail uses stored summary values and grant project period', () => {
  const row = {
    role: 'AO', phone: '555-0100', source: 'PAM', startDate: '2024-01-02', endDate: '2024-12-31',
    updatedAt: '2024-01-03T15:04:00.000Z', jobTitle: 'Director', department: 'Research', comment: 'Call first',
    fain: 'FAIN-1', pmsStatus: 'Active', recipient: 'Recipient One', programOffice: 'Old program office',
    projectPeriodStart: '2024-01-01', projectPeriodEnd: '2024-12-31',
  };
  const store = Object.create(ContactDataStore.prototype);
  store.db = { prepare: () => ({ all: () => [row] }) };

  const detail = store.getContactDetail('A Contact', 'a@example.gov', 'all', '2024-06-01');

  assert.equal(detail.jobTitle, 'Director');
  assert.deepEqual(detail.departments, ['Research']);
  assert.equal(detail.comment, 'Call first');
  assert.equal(detail.assignments[0].projectPeriod, '1/1/2024-12/31/2024');
  assert.equal(detail.grantAssociations[0].projectPeriod, '1/1/2024-12/31/2024');
});
