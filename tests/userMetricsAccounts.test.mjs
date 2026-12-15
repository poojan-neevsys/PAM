import test from 'node:test';
import assert from 'node:assert/strict';
import { filterUserAccountRows, userAccountFiltersFrom, userAccountRows } from '../dist/userMetrics.js';

test('userAccountRows groups memberships into one row per username', () => {
  const rows = userAccountRows([
    { email: 'admin@example.test', licenseGroup: 'ADMINISTRATORS', status: 'active' },
    { email: 'admin@example.test', licenseGroup: 'Portfolio A', status: 'active' },
    { email: 'user@example.test', licenseGroup: 'FEATURE_METRIC', status: 'inactive' },
  ]);

  assert.deepEqual(rows.map((row) => ({
    username: row.username,
    status: row.status,
    portfolioGroups: row.portfolioGroups,
    roleGroups: row.roleGroups,
    allGroups: row.allGroups,
  })), [
    {
      username: 'admin@example.test',
      status: 'active',
      portfolioGroups: ['Portfolio A'],
      roleGroups: ['ADMINISTRATORS'],
      allGroups: ['ADMINISTRATORS', 'Portfolio A'],
    },
    {
      username: 'user@example.test',
      status: 'inactive',
      portfolioGroups: [],
      roleGroups: ['FEATURE_METRIC'],
      allGroups: ['FEATURE_METRIC'],
    },
  ]);
});

test('userAccountFiltersFrom defaults Status to active and reads the Username query', () => {
  const defaults = userAccountFiltersFrom(new URLSearchParams());
  assert.equal(defaults.status, 'active');
  assert.equal(defaults.username, '');

  const filters = userAccountFiltersFrom(new URLSearchParams('status=inactive&q=%20Example%20'));
  assert.equal(filters.status, 'inactive');
  assert.equal(filters.username, 'Example');
});

test('filterUserAccountRows applies Status and case-insensitive Username matching', () => {
  const rows = userAccountRows([
    { email: 'Admin@example.test', licenseGroup: 'ADMINISTRATORS', status: 'active' },
    { email: 'admin-inactive@example.test', licenseGroup: 'ADMINISTRATORS', status: 'inactive' },
    { email: 'other@example.test', licenseGroup: 'ADMINISTRATORS', status: 'active' },
  ]);

  const matching = filterUserAccountRows(rows, { status: 'active', username: 'ADMIN' });
  assert.deepEqual(matching.map((row) => row.username), ['Admin@example.test']);

  const allStatuses = filterUserAccountRows(rows, { status: 'all', username: 'admin' });
  assert.deepEqual(allStatuses.map((row) => row.username), ['Admin@example.test', 'admin-inactive@example.test']);
});
