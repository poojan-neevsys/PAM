import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GrantsGrid } from '../dist/contactsByGrant/grid.js';
import { BulkEditGrantorAssignment } from '../dist/EditGrantorAssignment.js';
import { RecipientMetricsPanel } from '../dist/RecipientMetricsView.js';
import { RecipientGrid } from '../dist/RecipientGridView.js';
import { GrantStore } from '../dist/stores/grants.js';
import { gridPaging } from '../dist/Pager.js';

const grant = (overrides = {}) => ({
  id: 1, fain: 'F-1', recipient: 'Recipient', region: '', grantProgram: '', programOffice: 'HEAD START', gsModule: 'GMM', status: 'Open',
  people: { GMS: [], GMO: [], PO: [], PAO: [], AO: [], 'PI/PD': [] }, ...overrides,
});

test('every grant can be ticked, and its cell does not open the row panel', () => {
  const html = renderToStaticMarkup(createElement(GrantsGrid, {
    caption: 'Grants', grants: [grant(), grant({ id: 2, gsModule: 'MGM' })], rowHref: (id) => `/grants?grant=${id}`,
  }));
  const cells = [...html.matchAll(/<td data-no-row-click[^>]*>(.*?)<\/td>/g)].map((m) => m[1]);
  assert.equal(cells.length, 2);
  for (const cell of cells) assert.doesNotMatch(cell, /disabled/);
});

test('Program Office shows the code and the name, also for a grant with two offices', () => {
  const html = renderToStaticMarkup(createElement(GrantsGrid, {
    caption: 'Grants', grants: [grant(), grant({ id: 2, programOffice: 'CHILD CARE;COMMUNITY SERVICES' })], rowHref: () => '', plainCells: true,
  }));
  assert.match(html, /<td>OHS - HEAD START<\/td>/);
  assert.match(html, /<td>OCC - CHILD CARE; OCS - COMMUNITY SERVICES<\/td>/);
});

test('the bulk edit says how many ticked grants are skipped', () => {
  const render = (skipped) => renderToStaticMarkup(createElement(BulkEditGrantorAssignment, { grants: [grant({ gsModule: 'MGM' })], skipped }));
  assert.match(render(1), /1 selected grant is not an MGM grant and will be skipped/);
  assert.match(render(2), /2 selected grants are not MGM grants and will be skipped/);
  assert.doesNotMatch(render(0), /skipped/);
});

test('the Alerts sort runs in SQL, puts blanks last and sorts by the first alert shown', () => {
  const store = Object.create(GrantStore.prototype);
  store.alertTablesExist = () => true;
  const { sql } = store.grantOrder({ sort: 'alerts', sortDir: 'desc' });
  assert.match(sql, /= '' ASC/);
  assert.match(sql, /LIMIT 1\), ''\) DESC, g\.fain DESC, g\.id DESC$/);
});

test('Recipients metrics: one colour per business type, commas and a whole average', () => {
  const labels = ['A', 'B', 'C', 'D', 'E', 'F', 'Not recorded', 'G'];
  const html = renderToStaticMarkup(createElement(RecipientMetricsPanel, {
    metrics: { total: 3505, averageGrants: 5.87, businessTypes: labels.map((label) => ({ label, count: 1234 })), ueiStatuses: [] },
  }));
  const colors = [...html.matchAll(/stroke="(#[0-9A-Fa-f]{6})"/g)].map((m) => m[1]);
  assert.equal(colors.length, labels.length);
  assert.equal(new Set(colors).size, labels.length);
  assert.match(html, /A \(1,234\)/);
  assert.match(html, />6<\/p>/);
});

test('the All Recipients card styles reach the browser unescaped, so its own arrow is hidden', () => {
  const html = renderToStaticMarkup(createElement(RecipientGrid, {
    rows: [], tab: 'active', tabHref: () => '', filters: {}, keyword: '', options: {}, paging: gridPaging(new URLSearchParams(), '/recipients', 0, 20),
  }));
  assert.match(html, /\.recipients-all>summary\{list-style:none/);
});
