import test from 'node:test';
import assert from 'node:assert/strict';
import { computeOwnerEmails } from '../dist/mpaRouting.js';

test('assignment start date is evaluated using the Eastern calendar date', () => {
  const owners = computeOwnerEmails(
    [{ role: 'GMS', email: 'owner@example.com', startDate: '2024-01-01', endDate: '2024-01-02', primary: true, source: 'PAM' }],
    [],
    new Date('2024-01-01T02:00:00Z')
  );

  assert.deepEqual(owners, []);
});

test('assignment end date remains inclusive on the Eastern calendar date', () => {
  const owners = computeOwnerEmails(
    [{ role: 'GMS', email: 'owner@example.com', startDate: '2024-01-01', endDate: '2024-01-01', primary: true, source: 'PAM' }],
    [],
    new Date('2024-01-02T02:00:00Z')
  );

  assert.deepEqual(owners, ['owner@example.com']);
});
