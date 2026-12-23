import test from 'node:test';
import assert from 'node:assert/strict';
import { filterSf425AlertRows, SF425_ALERT_NAMES } from '../dist/sf425Alerts.js';
import { sf425AlertTiles } from '../dist/sf425Alerts.js';
import { ASSIGNMENT_ALERT_TYPES } from '../dist/assignmentAlerts.js';
import { grantMetricTiles } from '../dist/grantMetricTiles.js';

const emptyFilters = {
  q: '', alert: [], portfolio: [], region: [], grantProgram: [], programOffice: [],
  gsModule: [], frequency: [], status: [], gms: [], gmo: [], po: [], pao: [],
};

function sf425Row(documentNumber, alert, submitted, grantClosed = false) {
  return {
    grantId: documentNumber.length,
    documentNumber,
    alerts: [alert],
    fain: '', recipient: '', portfolio: '', region: '', grantProgram: '', programOffice: '',
    gsModule: '', reportingPeriod: '', reportingFrequency: '', reportStatus: '', submitted,
    grantClosed,
    people: { GMS: [], GMO: [], PO: [], PAO: [] },
  };
}

test('ACTIVE list total matches the sum of the four SF-425 alert tiles for single-alert reports', () => {
  const rows = SF425_ALERT_NAMES.map((alert, i) => ({
    ...sf425Row(`DOC-${i}`, alert, true),
    grantId: i + 1,
  }));
  const activeRows = filterSf425AlertRows(rows, 'active', emptyFilters);
  const tiles = sf425AlertTiles(
    rows.map((row) => ({ id: row.grantId, status: 'Open' })),
    rows.map((row) => ({ grantId: row.grantId, alert: row.alerts[0] })),
  );

  assert.equal(activeRows.length, tiles.reportTiles.reduce((sum, tile) => sum + tile.count, 0));
});

test('ACTIVE includes submitted reports waiting for review and excludes reports on closed grants', () => {
  const reviewAlert = SF425_ALERT_NAMES.find((alert) => alert.toLowerCase().includes('review'));
  assert.ok(reviewAlert);
  const rows = [
    sf425Row('DOC-REVIEW', reviewAlert, true),
    sf425Row('DOC-CLOSED', reviewAlert, true, true),
  ];

  const activeRows = filterSf425AlertRows(rows, 'active', emptyFilters);
  assert.deepEqual(activeRows.map((row) => row.documentNumber), ['DOC-REVIEW']);
});

test('assignment tile counts grants with any shared assignment alert once each', () => {
  const expectedTypes = ['No GMS', 'No GMO', 'No PO', 'No PAO'];
  for (const alert of expectedTypes) assert.ok(ASSIGNMENT_ALERT_TYPES.includes(alert));

  const rows = [
    ...ASSIGNMENT_ALERT_TYPES.map((alert) => ({ grantId: 1, alert, since: '2026-01-01' })),
    { grantId: 2, alert: ASSIGNMENT_ALERT_TYPES[0], since: '2026-01-01' },
    { grantId: 3, alert: 'Unrelated alert', since: '2026-01-01' },
  ];
  const tile = grantMetricTiles([1, 2, 3], rows).alerts.find((item) => item.key === 'assignment');
  assert.equal(tile.today, 2);
});
