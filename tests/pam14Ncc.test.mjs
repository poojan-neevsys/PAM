import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  NCC_DEFAULT_ALERTS,
  filterNccAlertRows,
  nccAlertName,
  nccAlertTiles,
} from '../dist/nccAlerts.js';
import { NccAlertsReport } from '../dist/NccAlertsReport.js';
import { formatReceivedDate } from '../dist/AmendmentAlertsReport.js';
import { defaultPageSize, gridPaging } from '../dist/Pager.js';

const FILTER_KEYS = [
  'portfolio', 'region', 'grantProgram', 'programOffice', 'recipient', 'gsModule',
  'substatus', 'gms', 'gmo', 'po', 'pao', 'alert',
];

function emptyFilters() {
  return Object.fromEntries(FILTER_KEYS.map((key) => [key, []]));
}

function row(overrides = {}) {
  return {
    grantId: 1,
    fain: 'FAIN-1',
    recipient: 'Recipient A',
    portfolio: 'Portfolio A',
    region: 'Region A',
    grantProgram: 'Program A',
    programOffice: 'Office A',
    gsModule: 'GMM A',
    people: { GMS: ['GMS A'], GMO: ['GMO A'], PO: ['PO A'], PAO: ['PAO A'] },
    applicationNumber: 'APP-1',
    alerts: ['NCC Past End Date'],
    dateReceived: '2026-10-01T16:53:00Z',
    daysSinceReceived: 1,
    substatus: 'SUBMITTED',
    status: 'In Progress',
    completed: false,
    ...overrides,
  };
}

test('NCC filters narrow rows across all fields and normalize legacy alert choices', () => {
  const match = row();
  const other = row({
    grantId: 2,
    applicationNumber: 'APP-2',
    portfolio: 'Portfolio B',
    region: 'Region B',
    grantProgram: 'Program B',
    programOffice: 'Office B',
    recipient: 'Recipient B',
    gsModule: 'GMM B',
    people: { GMS: ['GMS B'], GMO: ['GMO B'], PO: ['PO B'], PAO: ['PAO B'] },
    alerts: ['NCC 30 Days Until Close'],
    substatus: 'REVIEW IN PROGRESS',
  });
  const filters = {
    portfolio: ['Portfolio A'], region: ['Region A'], grantProgram: ['Program A'],
    programOffice: ['Office A'], recipient: ['Recipient A'], gsModule: ['GMM A'],
    substatus: ['SUBMITTED'], gms: ['GMS A'], gmo: ['GMO A'], po: ['PO A'],
    pao: ['PAO A'], alert: ['Past End Date'],
  };
  assert.deepEqual(
    filterNccAlertRows([match, other], 'all', filters).map((r) => r.applicationNumber),
    ['APP-1'],
  );
  assert.equal(nccAlertName('Past End Date'), 'NCC Past End Date');
});

test('Alert defaults contain the requested three NCC alerts in order', () => {
  assert.deepEqual([...NCC_DEFAULT_ALERTS], [
    'NCC Past End Date',
    'NCC 30 Days Until Close',
    'NCC 90 Days Until Close',
  ]);
});

test('Date Received includes the expected Eastern date, time, and zone', () => {
  assert.equal(formatReceivedDate('2026-10-01T16:53:00Z'), '10/1/2026 12:53 PM EDT');
});

test('NCC tile reports active NCC count and its Active Grants share', () => {
  const rows = [
    row({ grantId: 1 }),
    row({ grantId: 1, applicationNumber: 'APP-2' }),
    row({ grantId: 2, completed: true }),
  ];
  const [tile] = nccAlertTiles(rows, 3);
  assert.equal(tile.label, 'Total Active NCCs');
  assert.equal(tile.count, 2);
  assert.match(tile.share, /^\d+(?:\.\d+)?% of all Active Grants$/);
});

test('NCC report renders filter rows in order and sorts Date Received descending by default', () => {
  const rows = [
    row({ applicationNumber: 'OLDER', dateReceived: '2026-10-01T16:53:00Z' }),
    row({ applicationNumber: 'NEWER', dateReceived: '2026-10-02T16:53:00Z' }),
  ];
  const keys = FILTER_KEYS;
  const options = Object.fromEntries(keys.map((key) => [key, []]));
  const selected = Object.fromEntries(keys.map((key) => [key, []]));
  const paging = gridPaging(new URLSearchParams(), '/reports/ncc-alerts', rows.length, defaultPageSize('other'));
  const markup = renderToStaticMarkup(createElement(NccAlertsReport, {
    rows,
    tiles: [{ label: 'Total Active NCCs', count: 2, share: '50% of all Active Grants' }],
    alertChart: [],
    substatusChart: [],
    tab: 'active',
    tabHref: (tab) => `/reports/ncc-alerts?tab=${tab}`,
    selected,
    options,
    paging,
    path: '/reports/ncc-alerts',
    controls: {
      keyword: '',
      exportHref: '/reports/ncc-alerts?export=1',
      returnTo: '/reports/ncc-alerts',
      savedFilters: [],
      saveOpen: false,
      saveAsHref: '/reports/ncc-alerts?saveFilter=1',
    },
  }));
  const orderedLabels = ['Portfolio', 'Region', 'Grant Program', 'Program Office', 'Recipient', 'GMM/MGM', 'Substatus', 'GMS', 'GMO', 'PO', 'PAO', 'Alert'];
  let previous = -1;
  for (const label of orderedLabels) {
    const next = markup.indexOf(label);
    assert.ok(next > previous, `expected ${label} after the preceding filter`);
    previous = next;
  }
  assert.match(markup, /Date Received/);
  assert.match(markup, /↓/);
  const tbody = markup.slice(markup.indexOf('<tbody>'));
  assert.ok(tbody.indexOf('NEWER') < tbody.indexOf('OLDER'));
});
