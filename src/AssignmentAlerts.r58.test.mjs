import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AssignmentAlertsReport } from '../dist/AssignmentAlertsReport.js';
import { assignmentAlertTiles, assignmentAlertsOf } from '../dist/assignmentAlerts.js';

const labels = [
  'No GMS Assigned',
  'No GMO Assigned',
  'No PO',
  'No PAO',
  'No GMO and GMS Assigned',
];

function reportMarkup() {
  const filters = {
    portfolio: [], region: [], grantProgram: [], programOffice: [], recipient: [],
    gsModule: [], gms: [], gmo: [], po: [], pao: [], alert: ['No GMS', 'No GMO', 'No PO', 'No PAO'],
  };
  const paging = {
    win: { start: 0, end: 0, page: 1, pages: 1 },
    page: 1,
    pageSize: 20,
    hrefFor: () => '/reports/assignment-alerts',
  };
  const controls = {
    keyword: '', exportHref: '/reports/assignment-alerts?export=1', returnTo: '/reports/assignment-alerts',
    savedFilters: [], saveState: undefined, saveOpen: false, saveAsHref: '/reports/assignment-alerts?saveFilter=1',
  };
  return renderToStaticMarkup(createElement(AssignmentAlertsReport, {
    rows: [],
    tiles: [
      { label: 'Total Assignment Alerts', count: 3 },
      { label: 'No GMO Assigned', count: 1 },
      { label: 'No GMS Assigned', count: 2 },
      { label: 'No GMO and GMS Assigned', count: 1 },
      { label: 'No PO', count: 1 },
      { label: 'No PAO', count: 0 },
    ],
    tab: 'active',
    tabHref: (tab) => `/reports/assignment-alerts?tab=${tab}`,
    filters,
    options: Object.fromEntries(Object.keys(filters).map((key) => [key, []])),
    paging,
    path: '/reports/assignment-alerts',
    editAssignmentEnabled: true,
    controls,
    activeGrantCount: 5,
  }));
}

test('assignment report retains tabs, action, alert tiles and chart alongside both panels', () => {
  const html = reportMarkup();
  assert.match(html, /Assignments/);
  assert.match(html, /All Active Grants/);
  assert.match(html, /Assignments Alerts/);
  assert.match(html, />Active</);
  assert.match(html, />All</);
  assert.match(html, /Edit Grantor Assignment/);
  assert.match(html, /No GMO and GMS Assigned/);
  assert.match(html, /Assignment Alerts by Type/);
});

test('assignment report orders filters and grid columns as specified', () => {
  const html = reportMarkup();
  const tableHead = html.match(/<thead>([\s\S]*?)<\/thead>/)?.[1] ?? '';
  const text = (value) => value.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&');
  const columns = ['FAIN', 'Alerts', 'Recipient', 'Grant Program', 'Program Office', 'GMM/MGM', 'State/Territory', 'GMS', 'GMO', 'PO', 'PAO', 'Action'];
  let last = -1;
  for (const column of columns) {
    const next = text(tableHead).indexOf(column);
    assert.ok(next > last, `${column} must follow the preceding grid column`);
    last = next;
  }
  const filterLabels = ['Portfolio', 'Region', 'Grant Program', 'Program Office', 'Recipient', 'GMM/MGM', 'GMS', 'GMO', 'PO', 'PAO', 'Alert'];
  last = -1;
  for (const label of filterLabels) {
    const next = html.indexOf(label, last + 1);
    assert.ok(next > last, `${label} must follow the preceding filter`);
    last = next;
  }
});

test('assignment alert display retains only the four assignment alert types', () => {
  assert.deepEqual(assignmentAlertsOf(['No GMS', 'Late Report', 'No PAO', 'No GMO', 'No PO']), ['No GMS', 'No PAO', 'No GMO', 'No PO']);
  assert.deepEqual(assignmentAlertsOf([' no gms ', 'Late Report']), [' no gms ']);
});

test('assignment tile totals retain their existing grant-counting rules', () => {
  const grant = (id, alerts) => ({
    id, alerts, fain: String(id), recipient: '', region: '', grantProgram: '', programOffice: '', gsModule: '', status: '',
    people: { GMS: [], GMO: [], PO: [], PAO: [], AO: [], 'PI/PD': [] },
  });
  const totals = assignmentAlertTiles([
    grant(1, ['No GMS', 'No GMO', 'Unrelated alert']),
    grant(2, ['No PO']),
    grant(3, ['Unrelated alert']),
  ]);
  const values = Object.fromEntries(totals.map(({ label, count }) => [label, count]));
  assert.equal(values['Total Assignment Alerts'], 2);
  assert.equal(values['No GMS Assigned'], 1);
  assert.equal(values['No GMO Assigned'], 1);
  assert.equal(values['No GMO and GMS Assigned'], 1);
  assert.equal(values['No PO'], 1);
  assert.equal(values['No PAO'], 0);
});
