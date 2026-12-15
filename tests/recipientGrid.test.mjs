import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRecipientGridTab, recipientGridRows } from '../dist/recipientGrid.js';

const noFilters = {
  portfolio: [],
  region: [],
  grantProgram: [],
  programOffice: [],
  recipientState: [],
  businessType: [],
  alert: [],
};

function grant(overrides = {}) {
  return {
    id: 1,
    recipient: 'Example Organization',
    recipientState: 'CA',
    businessType: 'Nonprofit',
    uei: 'UEI-1',
    ueiExpirationDate: '2027-01-01',
    status: 'Open',
    portfolio: 'Portfolio A',
    region: 'Region 1',
    grantProgram: 'Program A',
    programOffice: 'Office A',
    alerts: [],
    ...overrides,
  };
}

test('defaults to Active and recognizes the All tab', () => {
  assert.equal(parseRecipientGridTab(undefined), 'active');
  assert.equal(parseRecipientGridTab('all'), 'all');
  assert.equal(parseRecipientGridTab('unknown'), 'active');
});

test('counts non-closed and closed grants and excludes closed-only recipients from Active', () => {
  const grants = [
    grant({ id: 1, status: 'Open' }),
    grant({ id: 2, status: 'CLOSED' }),
    grant({ id: 3, recipient: 'Closed Organization', uei: 'UEI-2', status: 'Closed' }),
  ];
  const active = recipientGridRows(grants, noFilters, 'active', '', '2026-01-01');
  assert.equal(active.length, 1);
  assert.deepEqual(
    active.map((row) => ({ name: row.name, activeGrants: row.activeGrants, closedGrants: row.closedGrants })),
    [{ name: 'Example Organization', activeGrants: 1, closedGrants: 1 }]
  );
  const all = recipientGridRows(grants, noFilters, 'all', '', '2026-01-01');
  assert.deepEqual(all.map((row) => row.name), ['Closed Organization', 'Example Organization']);
});

test('shows the required fallback name and filters rows by recipient, UEI, and selected fields', () => {
  const grants = [
    grant({ id: 1, recipient: '', uei: 'UEI-EMPTY-NAME', region: 'Region 2' }),
    grant({ id: 2, recipient: 'Searchable Recipient', uei: 'UEI-SEARCH' }),
  ];
  const fallback = recipientGridRows(grants, noFilters, 'all', 'UEI-EMPTY', '2026-01-01');
  assert.equal(fallback.length, 1);
  assert.equal(fallback[0].name, '[No Recipient Name] for UEI UEI-EMPTY-NAME');

  const byName = recipientGridRows(grants, noFilters, 'all', 'searchable rec', '2026-01-01');
  assert.deepEqual(byName.map((row) => row.uei), ['UEI-SEARCH']);
  const byFilter = recipientGridRows(
    grants,
    { ...noFilters, region: ['Region 2'] },
    'all',
    '',
    '2026-01-01'
  );
  assert.deepEqual(byFilter.map((row) => row.uei), ['UEI-EMPTY-NAME']);
});
