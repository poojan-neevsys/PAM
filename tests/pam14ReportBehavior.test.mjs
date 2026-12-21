import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AlertBadges } from '../dist/PaymentRequestsQueue.js';
import { ReportFilterForm, ReportSortTh, reportSortFrom, sortReportRows } from '../dist/ReportGridControls.js';
import { formatDisplayPeriod } from '../dist/displayFormat.js';

test('report filter menu contains saved filters while removing the old links below the boxes', () => {
  const markup = renderToStaticMarkup(React.createElement(ReportFilterForm, {
    gridKey: 'test-grid',
    gridName: 'Test Grid',
    path: '/reports/test',
    clearHref: '/reports/test',
    controls: {
      keyword: '',
      returnTo: '/reports/test',
      savedFilters: [{ id: 1, name: 'My saved filter', href: '/reports/test?region=1', isDefault: false }],
      saveOpen: false,
      saveAsHref: '/reports/test?saveFilter=1',
    },
  }, React.createElement('input', { type: 'text', name: 'region' })));
  assert.doesNotMatch(markup, /Apply Filters/);
  assert.match(markup, /My saved filter/);
  assert.match(markup, /pam-filter-menu/);
  assert.match(markup, /Clear Filters/);
  assert.match(markup, /Save Filters As/);
});

test('report alert badges show every alert in display order with its mapped colors', () => {
  const markup = renderToStaticMarkup(React.createElement(AlertBadges, {
    all: true,
    alerts: ['PAA Past End Date', 'SF-425 Review 14+ Days', 'New Recipient'],
  }));
  assert.ok(markup.indexOf('New Recipient') < markup.indexOf('SF-425 Review 14+ Days'));
  assert.ok(markup.indexOf('SF-425 Review 14+ Days') < markup.indexOf('PAA Past End Date'));
  assert.match(markup, /#F4E3DB/);
  assert.match(markup, /#B50909/);
  assert.match(markup, /#E7F6F8/);
  assert.match(markup, /#E9E9E9/);
});

test('report sort parsing, row ordering, and sortable header direction work together', () => {
  const sort = reportSortFrom('/reports/test?tab=all&sort=name&dir=desc', 'id', 'asc');
  assert.deepEqual(sort, { key: 'name', dir: 'desc' });
  const rows = [{ name: 'Alpha' }, { name: 'Charlie' }, { name: 'Bravo' }];
  assert.deepEqual(sortReportRows(rows, sort, { name: (row) => row.name }).map((row) => row.name), ['Charlie', 'Bravo', 'Alpha']);
  const markup = renderToStaticMarkup(React.createElement(ReportSortTh, {
    label: 'Name', sortKey: 'name', sort, base: '/reports/test?tab=all',
  }));
  assert.match(markup, /aria-sort="descending"/);
  assert.match(markup, /↓/);
  assert.match(markup, /sort=name&amp;dir=asc/);
});

test('period formatting uses M/D/YYYY endpoints and an en dash for an empty period', () => {
  assert.equal(formatDisplayPeriod('2021-01-01', '2021-12-31'), '1/1/2021-12/31/2021');
  assert.equal(formatDisplayPeriod('2021-01-01', ''), '1/1/2021-–');
  assert.equal(formatDisplayPeriod('', ''), '–');
});
