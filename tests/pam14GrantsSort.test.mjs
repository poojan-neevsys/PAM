import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GrantsGrid, gridCellText } from '../dist/contactsByGrant/grid.js';
import { GrantStore } from '../dist/stores/grants.js';

function renderGrid(sort, sortHref = (key, dir) => `/grants?sort=${key}&dir=${dir}`) {
  return renderToStaticMarkup(createElement(GrantsGrid, {
    caption: 'Grants',
    grants: [],
    rowHref: (id) => `/grants/${id}`,
    plainCells: true,
    sort,
    sortHref,
  }));
}

test('the default FAIN header indicates ascending order', () => {
  const html = renderGrid({ key: 'fain', dir: 'asc' });
  assert.match(html, /<a[^>]*>FAIN<\/a>/);
  assert.match(html, /↑/);
  assert.match(html, /aria-sort="ascending"/);
});

test('a new column sorts ascending and the active ascending column offers descending', () => {
  const first = renderGrid({ key: 'fain', dir: 'asc' });
  assert.match(first, /href="[^"]*sort=recipient&amp;dir=asc"[^>]*>Recipient<\/a>/);

  const second = renderGrid({ key: 'recipient', dir: 'asc' });
  assert.match(second, /href="[^"]*sort=recipient&amp;dir=desc"[^>]*>Recipient<\/a>/);
  assert.match(second, /aria-sort="ascending"/);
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
  assert.match(rowQuery, /ORDER BY g\.recipient DESC, g\.fain DESC, g\.id DESC LIMIT \? OFFSET \?/);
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
