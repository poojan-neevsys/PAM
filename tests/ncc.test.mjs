import { createRequire } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { nccRowsFor } = require('../dist/ncc.js');

test('NCC rows hide completed items by default and show them after toggling, with open items first', () => {
  const records = [
    { id: 1, applicationNumber: 'APP-1', dateReceived: '2026-01-03', status: 'In Progress', substatus: '', alerts: [] },
    { id: 2, applicationNumber: 'APP-2', dateReceived: '2026-01-05', status: 'Pending', substatus: '', alerts: [] },
    { id: 3, applicationNumber: 'APP-3', dateReceived: '2026-01-04', status: 'Complete', substatus: '', alerts: [] },
  ];
  const today = new Date('2026-01-10T00:00:00.000Z');
  const ids = (rows) => rows.map((row) => row.id);

  assert.deepEqual(ids(nccRowsFor(records, false, today)), [2, 1]);
  assert.deepEqual(ids(nccRowsFor(records, true, today)), [2, 1, 3]);
});
