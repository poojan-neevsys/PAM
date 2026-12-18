import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ContactStore } from '../dist/contactStore.js';

test('SF-425 report paging returns only the requested rows and the total count', () => {
  const store = new ContactStore(':memory:');
  try {
    const grant = store.db.prepare('INSERT INTO grant_record (fain, status, recipient) VALUES (?, ?, ?)');
    const first = Number(grant.run('FAIN-1', 'O', 'Recipient 1').lastInsertRowid);
    const second = Number(grant.run('FAIN-2', 'O', 'Recipient 2').lastInsertRowid);
    store.addFfrReport(first, { documentNumber: 'DOC-1', reportingPeriod: 'P1', reportingFrequency: 'Annual', dueDate: '2026-01-01' });
    store.addFfrReport(second, { documentNumber: 'DOC-2', reportingPeriod: 'P2', reportingFrequency: 'Annual', dueDate: '2026-02-01' });
    store.addFfrReport(first, { documentNumber: 'DOC-3', reportingPeriod: 'P3', reportingFrequency: 'Annual', dueDate: '2026-03-01' });

    assert.equal(store.countAllFfrReports(), 3);
    const page = store.listAllFfrReports({ limit: 1, offset: 1 });
    assert.deepEqual(page.map((row) => [row.fain, row.documentNumber, row.dueDate]), [['FAIN-2', 'DOC-2', '2026-02-01']]);
  } finally {
    store.close();
  }
});

test('getGrant includes a closed grant', () => {
  const store = new ContactStore(':memory:');
  try {
    const result = store.db.prepare('INSERT INTO grant_record (fain, status, recipient) VALUES (?, ?, ?)').run('FAIN-CLOSED', 'C', 'Recipient');
    const grant = store.getGrant(Number(result.lastInsertRowid));
    assert.equal(grant?.fain, 'FAIN-CLOSED');
    assert.equal(grant?.status, 'Closed');
  } finally {
    store.close();
  }
});
