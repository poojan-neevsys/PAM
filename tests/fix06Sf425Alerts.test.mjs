import test from 'node:test';
import assert from 'node:assert/strict';
import { filterSf425AlertRows, parseSf425AlertsTab, sf425AlertTiles } from '../dist/sf425Alerts.js';
import { SF425_ALERT_NAMES } from '../dist/sf425Alerts.js';

const emptyFilters = {
  q: '', alert: [], portfolio: [], region: [], grantProgram: [], programOffice: [], gsModule: [],
  frequency: [], status: [], gms: [], gmo: [], po: [], pao: [],
};

function row(overrides = {}) {
  return {
    grantId: 1, documentNumber: 'DOC-1', alerts: [SF425_ALERT_NAMES[0]], fain: 'FAIN-1', recipient: 'Recipient A',
    portfolio: 'Portfolio A', region: 'Region A', grantProgram: 'Program A', programOffice: 'Office A', gsModule: 'GMM',
    reportingPeriod: '2026-01-01 to 2026-03-31', reportingFrequency: 'quarterly', reportStatus: 'Created',
    submitted: false, grantClosed: false,
    people: { GMS: ['Manager A'], GMO: [], PO: [], PAO: [], AO: [], 'PI/PD': [] },
    ...overrides,
  };
}

test('SF-425 tab parsing defaults to Active and recognizes All', () => {
  assert.equal(parseSf425AlertsTab(null), 'active');
  assert.equal(parseSf425AlertsTab('all'), 'all');
  assert.equal(parseSf425AlertsTab('unknown'), 'active');
});

test('SF-425 Active filtering excludes submitted and closed-grant reports while All retains them', () => {
  const rows = [row(), row({ grantId: 2, documentNumber: 'DOC-2', submitted: true }), row({ grantId: 3, documentNumber: 'DOC-3', grantClosed: true })];
  assert.deepEqual(filterSf425AlertRows(rows, 'active', emptyFilters).map((r) => r.documentNumber), ['DOC-1']);
  assert.deepEqual(filterSf425AlertRows(rows, 'all', emptyFilters).map((r) => r.documentNumber), ['DOC-1', 'DOC-2', 'DOC-3']);
});

test('SF-425 filters combine search and selected alert values', () => {
  const rows = [row(), row({ grantId: 2, documentNumber: 'DOC-2', fain: 'OTHER' })];
  const filters = { ...emptyFilters, q: 'fain-1', alert: [SF425_ALERT_NAMES[0]] };
  assert.deepEqual(filterSf425AlertRows(rows, 'all', filters).map((r) => r.documentNumber), ['DOC-1']);
});

test('SF-425 alert tiles count unique active grants and use the active-grant denominator', () => {
  const alert = SF425_ALERT_NAMES[0];
  const tiles = sf425AlertTiles(
    [{ id: 1, status: 'Active' }, { id: 2, status: 'Closed' }, { id: 3, status: 'Active' }],
    [{ grantId: 1, alert }, { grantId: 1, alert }, { grantId: 2, alert }]
  );
  assert.equal(tiles.activeGrants, 2);
  assert.equal(tiles.grantsWithAlerts, 1);
  assert.equal(tiles.percent, 50);
});
