import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterNccAlertRows,
  nccAlertBreakdown,
  nccAlertTiles,
  nccSubstatusBreakdown,
} from '../dist/nccAlerts.js';

const row = (overrides = {}) => ({
  grantId: 1,
  fain: 'FAIN-1',
  recipient: 'Recipient One',
  people: { GMS: [], GMO: [], PO: [], PAO: [], AO: [], 'PI/PD': [] },
  applicationNumber: 'APP-1',
  alerts: ['90 Days Until Close'],
  dateReceived: '2026-01-01',
  daysSinceReceived: 10,
  substatus: 'SUBMITTED',
  status: 'In Progress',
  completed: false,
  ...overrides,
});

test('Active excludes completed NCCs and ignores status filters; All applies them', () => {
  const active = row();
  const completed = row({ applicationNumber: 'APP-2', status: 'Complete', completed: true });
  const rows = [active, completed];
  const filters = { alert: [], substatus: [], status: ['Complete'] };

  assert.deepEqual(
    filterNccAlertRows(rows, 'active', filters).map((r) => r.applicationNumber),
    ['APP-1'],
  );
  assert.deepEqual(
    filterNccAlertRows(rows, 'all', filters).map((r) => r.applicationNumber),
    ['APP-2'],
  );
});

test('NCC tiles and breakdowns count active NCCs by alert and in-progress substatus', () => {
  const rows = [
    row(),
    row({ applicationNumber: 'APP-2', alerts: ['30 Days Until Close'], substatus: 'WORK IN PROGRESS' }),
    row({ applicationNumber: 'APP-3', alerts: ['Past End Date'], substatus: 'REVIEW IN PROGRESS', completed: true, status: 'Complete' }),
  ];

  assert.deepEqual(
    nccAlertTiles(rows).map(({ label, count }) => [label, count]),
    [['Total Active NCCs (%)', 2]],
  );
  assert.deepEqual(
    nccAlertBreakdown(rows).map(({ label, value }) => [label, value]),
    [['90 Days Until Close', 1], ['30 Days Until Close', 1], ['Past End Date', 0]],
  );
  assert.deepEqual(
    nccSubstatusBreakdown(rows).map(({ label, value }) => [label, value]),
    [['SUBMITTED', 1], ['WORK IN PROGRESS', 1], ['REVIEW IN PROGRESS', 0]],
  );
});
