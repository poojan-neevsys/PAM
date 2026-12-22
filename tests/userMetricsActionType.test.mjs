import test from 'node:test';
import assert from 'node:assert/strict';
import { userActivityGridRows } from '../dist/userMetrics.js';

test('activity rows show the required action types for list and record-detail pages', () => {
  const rows = userActivityGridRows([
    { at: '2026-01-01T00:00:00Z', email: 'user@example.com', activity: 'page_visit', detail: '/grants' },
    { at: '2026-01-01T00:01:00Z', email: 'user@example.com', activity: 'record_visit', detail: '/grants/12' },
  ]);

  assert.deepEqual(rows.map((row) => row.type), ['View Record List', 'View Site Record View']);
});

test('activity rows show the dashboard action type and use the interface action type for other pages', () => {
  const rows = userActivityGridRows([
    { at: '2026-01-01T00:00:00Z', email: 'user@example.com', activity: 'page_visit', detail: '/dashboard-metrics' },
    { at: '2026-01-01T00:01:00Z', email: 'user@example.com', activity: 'page_visit', detail: '/sign-in' },
  ]);

  assert.deepEqual(rows.map((row) => row.type), ['View Record Dashboard', 'View Site Interface']);
});
