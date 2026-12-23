import test from 'node:test';
import assert from 'node:assert/strict';
import { filterUserActivityRows, userActivityGridRows } from '../src/userMetrics.ts';

test('activity grid maps a record visit into the record columns', () => {
  const [row] = userActivityGridRows([
    { at: '2026-12-15T10:30:00.000Z', email: 'admin@example.org', activity: 'record_visit', detail: '/grants/42' },
  ]);

  assert.deepEqual(
    {
      timestamp: row.timestamp,
      username: row.username,
      type: row.type,
      recordTypeName: row.recordTypeName,
      recordTypeUrlStub: row.recordTypeUrlStub,
      identifier: row.identifier,
      view: row.view,
    },
    {
      timestamp: '2026-12-15T10:30:00.000Z',
      username: 'admin@example.org',
      type: 'View Site Record View',
      recordTypeName: 'Grant',
      recordTypeUrlStub: '/grants',
      identifier: '42',
      view: '',
    }
  );
});

test('activity filters combine selected values and search across searchable columns', () => {
  const rows = [
    {
      timestamp: '2026-12-15T10:30:00.000Z', username: 'admin@example.org', type: 'Record visit',
      recordTypeName: 'Grant', recordTypeUrlStub: '/grants', identifier: '42', view: '',
      filter: '', environment: 'Production', siteUrlStub: '/pam',
    },
    {
      timestamp: '2026-12-14T09:00:00.000Z', username: 'reader@example.org', type: 'Page visit',
      recordTypeName: '', recordTypeUrlStub: '', identifier: '', view: '/reports',
      filter: '', environment: 'Test', siteUrlStub: '/pam',
    },
  ];

  const matches = filterUserActivityRows(rows, {
    timestamp: '2026-12-15', username: 'admin@example.org', environment: 'Production',
    siteUrlStub: '/pam', recordTypeName: 'Grant', search: '42',
  });
  assert.deepEqual(matches.map((row) => row.identifier), ['42']);

  const byView = filterUserActivityRows(rows, {
    timestamp: '', username: '', environment: '', siteUrlStub: '', recordTypeName: '', search: 'REPORTS',
  });
  assert.deepEqual(byView.map((row) => row.view), ['/reports']);
});
