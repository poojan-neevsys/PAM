import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterUserLoginRows,
  userLoginFiltersFrom,
  userLoginGridRows,
} from '../src/userMetrics.ts';

test('login grid maps sign-in events and excludes sign-out events', () => {
  const rows = userLoginGridRows([
    { event: 'sign_in', result: 'success', occurredAt: '2026-12-14T10:00:00.000Z', userEmail: 'admin@example.test' },
    { event: 'sign_out', result: 'success', occurredAt: '2026-12-14T11:00:00.000Z', userEmail: 'admin@example.test' },
    { event: 'sign_in', result: 'failed', occurredAt: '2026-12-14T12:00:00.000Z', userEmail: 'other@example.test' },
  ]);

  assert.equal(rows.length, 2);
  assert.equal(rows[0].username, 'admin@example.test');
  assert.equal(rows[0].loginAt, '2026-12-14T10:00:00.000Z');
  assert.equal(rows[0].status, 'Succeeded');
  assert.equal(rows[1].status, 'Failed');
});

test('login filters default to succeeded and match all supplied values', () => {
  const rows = userLoginGridRows([
    { event: 'sign_in', result: 'success', occurredAt: '2026-12-14T10:00:00.000Z', userEmail: 'admin@example.test' },
    { event: 'sign_in', result: 'success', occurredAt: '2026-12-13T10:00:00.000Z', userEmail: 'admin@example.test' },
    { event: 'sign_in', result: 'failed', occurredAt: '2026-12-14T10:00:00.000Z', userEmail: 'admin@example.test' },
    { event: 'sign_in', result: 'success', occurredAt: '2026-12-14T10:00:00.000Z', userEmail: 'other@example.test' },
  ]);

  const defaults = userLoginFiltersFrom(new URLSearchParams());
  assert.equal(defaults.status, 'succeeded');
  assert.equal(filterUserLoginRows(rows, { ...defaults, from: '2026-12-14', to: '2026-12-14', username: 'admin@example.test' }).length, 1);
  assert.equal(filterUserLoginRows(rows, defaults).length, 3);
  assert.equal(filterUserLoginRows(rows, { ...defaults, status: 'failed' }).length, 1);
});

test('unknown status defaults to succeeded and malformed timestamp is ignored', () => {
  const filters = userLoginFiltersFrom(new URLSearchParams('loginStatus=unknown&loginFrom=not-a-date&loginTo=2026-13'));
  assert.equal(filters.status, 'succeeded');
  assert.equal(filters.from, '');
  assert.equal(filters.to, '');
});
