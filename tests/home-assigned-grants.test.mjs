import test from 'node:test';
import assert from 'node:assert/strict';
import { ContactStore } from '../dist/contactStore.js';

function storeWith(assignments, grants) {
  const store = Object.create(ContactStore.prototype);
  store.db = {
    prepare(sql) {
      if (sql.includes('SELECT grant_id AS grantId, role, start_date AS startDate')) {
        return { all: () => assignments };
      }
      if (sql.includes('WHERE EXISTS (SELECT 1 FROM grant_assignment')) {
        return { all: () => grants };
      }
      if (sql.includes('SELECT DISTINCT name FROM grant_assignment')) {
        return { all: () => [] };
      }
      // AB#FIX-02: alerts are read from GMPA_ALERT once the nightly refresh has created it; here it has not (no alerts).
      if (sql.includes('FROM sqlite_master')) return { get: () => undefined };
      if (sql.includes('FROM grant_note')) return { all: () => [] };
      throw new Error(`Unexpected query: ${sql}`);
    },
  };
  return store;
}

const grant = (id) => ({
  id,
  fain: `F-${id}`,
  recipient: 'Recipient',
  portfolio: '',
  region: '',
  grantProgram: '',
  programOffice: '',
  budgetPeriodEnd: '',
  projectPeriodEnd: '',
});

test('listAssignedGrants includes active eligible roles and applies inclusive date boundaries', () => {
  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const assignments = [
    { grantId: 1, role: 'GMS', startDate: today, endDate: today },
    { grantId: 2, role: 'GMO Assignment', startDate: '', endDate: '' },
    { grantId: 3, role: 'PO', startDate: tomorrow, endDate: '' },
    { grantId: 4, role: 'PAO', startDate: '', endDate: yesterday },
    { grantId: 5, role: 'AO', startDate: '', endDate: '' },
  ];
  const store = storeWith(assignments, assignments.map((a) => grant(a.grantId)));

  const result = store.listAssignedGrants(' User@Example.com ');

  assert.deepEqual(result.map((row) => row.id), [1, 2]);
});

test('listAssignedGrants returns no grants for a blank email without querying storage', () => {
  const store = Object.create(ContactStore.prototype);
  store.db = { prepare() { throw new Error('Storage must not be queried for a blank email'); } };

  assert.deepEqual(store.listAssignedGrants('  '), []);
});
