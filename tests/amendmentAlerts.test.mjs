import test from 'node:test';
import assert from 'node:assert/strict';
import {
  amendmentTiles,
  filterAmendmentRows,
  paaAlertBreakdown,
  paaSubstatusBreakdown,
  parseAmendmentTab,
} from '../dist/amendmentAlerts.js';

function row(overrides = {}) {
  return {
    grantId: 1,
    fain: 'FAIN-1',
    recipient: 'Recipient',
    people: { GMS: [], GMO: [], PO: [], PAO: [], AO: [], 'PI/PD': [] },
    applicationNumber: 'APP-1',
    alerts: [],
    paaType: 'Type A',
    dateReceived: '2026-01-01',
    daysSinceReceived: 10,
    substatus: 'SUBMITTED (POST AWARD)',
    status: 'IN PROGRESS',
    completed: false,
    ...overrides,
  };
}

const noFilters = {
  portfolio: [], region: [], grantProgram: [], programOffice: [], recipient: [], gsModule: [],
  paaType: [], substatus: [], gms: [], gmo: [], po: [], pao: [], status: [], alert: [],
};

test('Active rows exclude completed amendments and All rows honor the status filter', () => {
  const rows = [
    row({ applicationNumber: 'active' }),
    row({ applicationNumber: 'complete', status: 'COMPLETE', completed: true }),
  ];

  assert.deepEqual(filterAmendmentRows(rows, 'active', noFilters).map((r) => r.applicationNumber), ['active']);
  assert.deepEqual(filterAmendmentRows(rows, 'all', { ...noFilters, status: ['complete'] }).map((r) => r.applicationNumber), ['complete']);
});

test('tiles and breakdowns count active amendments and their alerts/substatuses', () => {
  const rows = [
    row({ alerts: ['PAA Active 45+ Days'] }),
    row({ grantId: 2, applicationNumber: 'other', substatus: 'WORK IN PROGRESS (POST AWARD)', alerts: ['PAA Past End Date'] }),
    row({ grantId: 3, applicationNumber: 'complete', completed: true, status: 'COMPLETE', alerts: ['PAA Active 45+ Days'] }),
  ];

  assert.deepEqual(amendmentTiles(rows, 8), [
    { label: 'Total Active Amendments (PAA)', count: 2, share: '25% of all Active Grants' },
    { label: 'Completed in the Last 30 Days', count: 1 },
  ]);
  assert.deepEqual(paaAlertBreakdown(rows).map((item) => [item.label, item.value]), [
    ['PAA Past End Date', 1],
    ['PAA Active 45+ Days', 1],
    ['PAA Active 1+ Year', 0],
  ]);
  assert.equal(paaSubstatusBreakdown(rows).find((item) => item.label === 'WORK IN PROGRESS (POST AWARD)').value, 1);
});

test('unknown and missing tab values default to Active', () => {
  assert.equal(parseAmendmentTab(undefined), 'active');
  assert.equal(parseAmendmentTab('unexpected'), 'active');
  assert.equal(parseAmendmentTab('all'), 'all');
});
