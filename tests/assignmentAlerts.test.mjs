import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assignmentAlertRows,
  assignmentAlertTiles,
  parseAssignmentAlertTab,
} from '../dist/assignmentAlerts.js';

const grant = (id, alerts, gms = []) => ({
  id,
  fain: `FAIN-${id}`,
  region: 'Region A',
  grantProgram: 'Program A',
  programOffice: 'Office A',
  recipient: 'Recipient A',
  gsModule: 'MGM',
  people: { GMS: gms, GMO: [], PO: [], PAO: [] },
  alerts,
});

const noFilters = () => ({
  portfolio: [],
  region: [],
  grantProgram: [],
  programOffice: [],
  recipient: [],
  gsModule: [],
  gms: [],
  gmo: [],
  po: [],
  pao: [],
  alert: [],
});

test('assignment alert tiles count grants matching each alert category', () => {
  const tiles = assignmentAlertTiles([
    grant(1, ['No GMO', 'No GMS']),
    grant(2, ['No PO']),
    grant(3, []),
  ]).map(({ label, count }) => ({ label, count }));

  assert.deepEqual(tiles, [
    { label: 'Total Assignment Alerts', count: 2 },
    { label: 'No GMO Assigned', count: 1 },
    { label: 'No GMS Assigned', count: 1 },
    { label: 'No GMO and GMS Assigned', count: 1 },
    { label: 'No PO', count: 1 },
    { label: 'No PAO', count: 0 },
  ]);
});

test('assignment alert rows apply the default alert set and additional filters', () => {
  const rows = [grant(1, ['No GMO', 'No GMS'], ['Morgan']), grant(2, ['No PO'])];

  assert.deepEqual(assignmentAlertRows(rows, noFilters()).map((row) => row.id), [1, 2]);

  const filters = noFilters();
  filters.alert = ['No GMS'];
  filters.gms = ['Morgan'];
  assert.deepEqual(assignmentAlertRows(rows, filters).map((row) => row.id), [1]);
});

test('assignment alert tab defaults to Active and recognizes All', () => {
  assert.equal(parseAssignmentAlertTab(null), 'active');
  assert.equal(parseAssignmentAlertTab('active'), 'active');
  assert.equal(parseAssignmentAlertTab('all'), 'all');
});
