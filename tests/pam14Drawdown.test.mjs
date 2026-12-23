import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DrawdownAlertsReport } from '../dist/DrawdownAlertsReport.js';
import {
  DRAWDOWN_ALERTS,
  DRAWDOWN_FILTER_FIELDS,
  drawdownFiltersFrom,
  filterDrawdownRows,
} from '../dist/drawdownAlerts.js';
import { gridPaging } from '../dist/Pager.js';

function row(overrides = {}) {
  return {
    grantId: 1,
    documentNumber: 'A-1',
    alerts: ['No Drawdown 90 Days'],
    fain: 'FAIN-1',
    recipient: 'Recipient One',
    obligationStart: '2024-01-01',
    obligationEnd: '2024-12-31',
    portfolio: 'Portfolio One',
    region: 'Region One',
    grantProgram: 'Program One',
    programOffice: 'Office One',
    gsModule: 'Module One',
    people: { GMS: ['GMS One'], GMO: ['GMO One'], PO: ['PO One'], PAO: ['PAO One'] },
    ...overrides,
  };
}

test('AC1, AC2, AC3, AC4: report renders both cards, sorted grid with ascending indicator, and ordered filter rows', () => {
  const rows = [row({ documentNumber: 'B-1' }), row({ documentNumber: 'A-1' })];
  const path = '/reports/drawdown-alerts';
  const paging = gridPaging(new URLSearchParams(), path, rows.length, 20);
  const filters = Object.fromEntries(DRAWDOWN_FILTER_FIELDS.map(({ key }) => [key, []]));
  const options = Object.fromEntries(DRAWDOWN_FILTER_FIELDS.map(({ key }) => [key, []]));
  const markup = renderToStaticMarkup(createElement(DrawdownAlertsReport, {
    rows,
    tiles: [],
    tab: 'active',
    tabHref: (tab) => `${path}?tab=${tab}`,
    filters,
    options,
    paging,
    path,
    controls: {
      keyword: '',
      exportHref: path,
      returnTo: path,
      savedFilters: [],
      saveOpen: false,
      saveAsHref: path,
    },
  }));

  assert.match(markup, /class="report-main"/);
  assert.match(markup, /class="report-side"/);
  assert.equal((markup.match(/class="card"/g) ?? []).length, 2);
  assert.ok(markup.indexOf('A-1') < markup.indexOf('B-1'));
  assert.match(markup, /↑|aria-sort="ascending"/);
  assert.match(markup, /type="search"/);
  const orderedLabels = ['PORTFOLIO', 'REGION', 'GRANT PROGRAM', 'PROGRAM OFFICE', 'RECIPIENT', 'GMM/MGM', 'GMS', 'GMO', 'PO', 'PAO', 'ALERT'];
  let previous = -1;
  for (const label of orderedLabels) {
    const position = markup.indexOf(`<span class="pam-filter-label">${label}</span>`);
    assert.ok(position > previous, `expected ${label} after the preceding filter`);
    previous = position;
  }
});

test('AC3, AC4: filter definitions use the required row-one and row-two labels in order', () => {
  assert.deepEqual(DRAWDOWN_FILTER_FIELDS.map(({ label }) => label), [
    'PORTFOLIO', 'REGION', 'GRANT PROGRAM', 'PROGRAM OFFICE', 'RECIPIENT',
    'GMM/MGM', 'GMS', 'GMO', 'PO', 'PAO', 'ALERT',
  ]);
});

test('AC5: every populated filter narrows rows, values within a filter are ORed, and boxes are ANDed', () => {
  const match = row();
  const other = row({
    documentNumber: 'B-1',
    alerts: ['No Drawdown 120 Days'],
    portfolio: 'Portfolio Two',
    region: 'Region Two',
    grantProgram: 'Program Two',
    programOffice: 'Office Two',
    recipient: 'Recipient Two',
    gsModule: 'Module Two',
    people: { GMS: ['GMS Two'], GMO: ['GMO Two'], PO: ['PO Two'], PAO: ['PAO Two'] },
  });
  const filters = {
    portfolio: ['Portfolio One'], region: ['Region One'], grantProgram: ['Program One'],
    programOffice: ['Office One'], recipient: ['Recipient One'], gsModule: ['Module One'],
    gms: ['not a match', 'GMS ONE'], gmo: ['GMO One'], po: ['PO One'], pao: ['PAO One'],
    alert: ['No Drawdown 90 Days'],
  };
  assert.deepEqual(filterDrawdownRows([match, other], filters).map((r) => r.documentNumber), ['A-1']);
  assert.deepEqual(filterDrawdownRows([match], { ...filters, region: ['Region Two'] }), []);
  assert.deepEqual(filterDrawdownRows([match], {} ).map((r) => r.documentNumber), ['A-1']);
});

test('AC6: absent ALERT parameter selects the four defaults while an explicit empty value clears them', () => {
  assert.deepEqual(drawdownFiltersFrom(new URLSearchParams()).alert, [...DRAWDOWN_ALERTS]);
  assert.deepEqual(drawdownFiltersFrom(new URLSearchParams('alert=')).alert, []);
  assert.deepEqual(drawdownFiltersFrom(new URLSearchParams('alert=No+Drawdown+120+Days')).alert, ['No Drawdown 120 Days']);
});
