import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GrantsGrid, gridCellText } from '../dist/contactsByGrant/grid.js';
import { GrantStore } from '../dist/stores/grants.js';

function renderGrid(sort, sortBase = '/grants?region=Region+4&q=abc') {
  return renderToStaticMarkup(createElement(GrantsGrid, {
    caption: 'Grants',
    grants: [],
    rowHref: (id) => `/grants/${id}`,
    plainCells: true,
    sort,
    sortBase,
  }));
}

test('the default FAIN header indicates ascending order', () => {
  const html = renderGrid({ key: 'fain', dir: 'asc' });
  assert.match(html, /<th[^>]*aria-sort="ascending"[^>]*><a[^>]*>FAIN<span[^>]*>↑<\/span><\/a>/);
  assert.equal((html.match(/↑|↓/g) ?? []).length, 1);
});

test('every Grants header except the checkbox sorts, and keeps the search and filters', () => {
  const headers = [...renderGrid().matchAll(/<th\b[^>]*>(.*?)<\/th>/g)].map((m) => m[1]);
  assert.match(headers[0], /id="select-all-grants"/);
  assert.doesNotMatch(headers[0], /href=/);
  const keys = headers.slice(1).map((h) => {
    const url = new URL(h.match(/href="([^"]*)"/)[1].replaceAll('&amp;', '&'), 'http://localhost');
    assert.equal(url.searchParams.get('region'), 'Region 4');
    assert.equal(url.searchParams.get('q'), 'abc');
    return url.searchParams.get('sort');
  });
  assert.deepEqual(keys, ['fain', 'alerts', 'recipient', 'grantProgram', 'programOffice', 'projectPeriod', 'status', 'GMS', 'GMO', 'PO', 'PAO']);
});

test('a new column sorts ascending and the active ascending column offers descending', () => {
  const first = renderGrid({ key: 'fain', dir: 'asc' });
  assert.match(first, /href="[^"]*sort=recipient&amp;dir=asc"[^>]*>Recipient<\/a>/);

  const second = renderGrid({ key: 'recipient', dir: 'asc' });
  assert.match(second, /aria-sort="ascending"[^>]*><a[^>]*href="[^"]*sort=recipient&amp;dir=desc"[^>]*>Recipient<span[^>]*>↑/);
});

test('grant rows use SQL ordering before applying the requested page', () => {
  const statements = [];
  const store = Object.create(GrantStore.prototype);
  store.db = {
    prepare(sql) {
      statements.push(sql);
      return { all: () => [] };
    },
  };
  store.currentBudgetByGrant = () => new Map();

  store.grantRows({ sort: 'recipient', sortDir: 'desc' }, undefined, { limit: 10, offset: 20 });
  const rowQuery = statements.find((sql) => sql.includes('SELECT g.id AS id'));
  assert.ok(rowQuery);
  // Blank recipients go last, also when the order is Z to A.
  assert.match(rowQuery, /ORDER BY (LOWER\(.*g\.recipient.*\)) = '' ASC, \1 DESC, g\.fain DESC, g\.id DESC LIMIT \? OFFSET \?/);
});

test('project period displays both dates in M/D/YYYY format', () => {
  const grant = {
    id: 1,
    fain: 'F-1',
    recipient: 'Recipient',
    region: '',
    grantProgram: '',
    programOffice: '',
    gsModule: '',
    people: {},
    projectPeriodStart: '2021-03-01',
    projectPeriodEnd: '2027-02-28',
  };
  assert.equal(gridCellText(grant, 'projectPeriod', {}), '3/1/2021-2/28/2027');
});

test('status displays in uppercase', () => {
  const grant = {
    id: 1,
    fain: 'F-1',
    recipient: 'Recipient',
    region: '',
    grantProgram: '',
    programOffice: '',
    gsModule: '',
    people: {},
    status: 'Open',
  };
  assert.equal(gridCellText(grant, 'status', {}), 'OPEN');
});
