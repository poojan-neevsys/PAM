import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv } from '../dist/fixedValueLists.js';
import { carryoverFiltersFrom, filterCarryoverRows } from '../dist/carryoverAlerts.js';

test('parseCsv handles quoted commas, doubled quotes, and CRLF records', () => {
  const rows = parseCsv('name,description\r\nNorth,"A, B"\r\nSouth,"said ""hello"""\r\n');
  assert.deepEqual(rows, [
    ['name', 'description'],
    ['North', 'A, B'],
    ['South', 'said "hello"'],
  ]);
});

test('Carryover filters parse defaults and match keyword and selected filter values', () => {
  const row = {
    grantId: 12,
    fain: 'FAIN-12',
    recipient: 'North Recipient',
    portfolio: 'Portfolio A',
    region: 'West',
    grantProgram: 'Program A',
    programOffice: 'Office A',
    projectPeriodStart: '',
    projectPeriodEnd: '',
    daysUntilEnd: null,
    authorized: 100,
    remaining: 40,
    status: 'Active',
    gsModule: 'MGM',
    people: { GMS: ['Alex'], GMO: [], PO: [], PAO: [] },
    alerts: ['Carryover Available'],
  };
  const defaults = carryoverFiltersFrom(new URLSearchParams());
  assert.equal(defaults.alert, 'Carryover Available');
  assert.equal(defaults.q, '');

  const filters = carryoverFiltersFrom(new URLSearchParams('q=fain-12&portfolio=Portfolio+A&gms=Alex'));
  assert.deepEqual(filterCarryoverRows([row], filters).map((r) => r.grantId), [12]);
  const nonMatch = carryoverFiltersFrom(new URLSearchParams('q=not-found'));
  assert.deepEqual(filterCarryoverRows([row], nonMatch).map((r) => r.grantId), []);
});
