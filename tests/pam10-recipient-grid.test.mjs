import test from 'node:test';
import assert from 'node:assert/strict';
import { recipientGridRows } from '../dist/recipientGrid.js';

const grant = (id, uei, status = 'Open') => ({
  id,
  recipient: 'Northwind Services',
  recipientState: 'WA',
  businessType: 'Nonprofit',
  uei,
  ueiExpirationDate: '2027-01-01',
  status,
  portfolio: 'P1',
  region: 'R1',
  grantProgram: 'Program A',
  programOffice: 'Office A',
  alerts: [],
});

const emptyFilters = { portfolio: [], region: [], grantProgram: [], programOffice: [], recipientState: [], businessType: [], alert: [] };

test('Recipients grid keeps same-name recipients with different UEIs in separate rows', () => {
  const rows = recipientGridRows(
    [grant(1, 'UEI-ONE'), grant(2, 'UEI-TWO')],
    emptyFilters,
    'active',
    '',
    '2026-12-18'
  ).map(({ name, uei, activeGrants, closedGrants }) => ({ name, uei, activeGrants, closedGrants }));

  assert.deepEqual(rows, [
    { name: 'Northwind Services', uei: 'UEI-ONE', activeGrants: 1, closedGrants: 0 },
    { name: 'Northwind Services', uei: 'UEI-TWO', activeGrants: 1, closedGrants: 0 },
  ]);
});

test('Recipients Active excludes recipients whose matching grants are all closed', () => {
  const rows = recipientGridRows(
    [grant(1, 'UEI-ONE', 'Closed')],
    emptyFilters,
    'active',
    '',
    '2026-12-18'
  );

  assert.equal(rows.length, 0);
});
