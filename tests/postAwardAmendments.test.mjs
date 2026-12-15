import test from 'node:test';
import assert from 'node:assert/strict';
import { daysSinceReceived, paaRowsFor } from '../src/postAwardAmendments.ts';

const record = (id, status, dateReceived) => ({
  id,
  applicationNumber: `APP-${id}`,
  paaType: 'Type A',
  dateReceived,
  status,
  substatus: '',
  alerts: [],
});

test('shows open PAAs by default and keeps them ahead of completed PAAs when showing all', () => {
  const records = [
    record(1, 'Completed', '2024-01-03'),
    record(2, 'In Progress', '2024-01-01'),
    record(3, 'Open', '2024-01-02'),
  ];
  const today = new Date('2024-01-10T00:00:00Z');

  assert.deepEqual(paaRowsFor(records, false, today).map((row) => row.id), [3, 2]);
  assert.deepEqual(paaRowsFor(records, true, today).map((row) => row.id), [3, 2, 1]);
});

test('computes whole UTC calendar days since receipt', () => {
  assert.equal(daysSinceReceived('2024-01-01', new Date('2024-01-10T23:00:00Z')), 9);
});

test('treats an impossible received date as invalid', () => {
  assert.equal(daysSinceReceived('2024-02-31', new Date('2024-03-10T00:00:00Z')), null);
});
