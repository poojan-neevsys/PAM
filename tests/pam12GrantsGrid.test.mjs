import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GrantsGrid } from '../dist/contactsByGrant/grid.js';
import { GRANT_ROLES } from '../dist/contactStore.js';

function headerTexts(html) {
  const row = html.match(/<thead>[\s\S]*?<\/thead>/)?.[0] ?? '';
  return [...row.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map(([, cell]) =>
    cell.replace(/<[^>]*>/g, '').trim(),
  );
}

function makeGrant() {
  return {
    id: 17,
    fain: 'FAIN-TEST-17',
    recipient: 'Example Recipient',
    grantProgram: 'Example Program',
    programOffice: 'Example Office',
    projectPeriodEnd: '2027-02-28',
    status: 'Open',
    gsModule: 'MGM',
    region: '',
    budgetPeriodEnd: '',
    people: Object.fromEntries(GRANT_ROLES.map((role) => [role, []])),
  };
}

test('Grants columns follow the required order, starting with the checkbox column', () => {
  const html = renderToStaticMarkup(createElement(GrantsGrid, {
    caption: 'Grants',
    grants: [],
    rowHref: (id) => `/grants?grant=${id}`,
    columns: [],
    plainCells: true,
  }));
  assert.deepEqual(headerTexts(html), [
    '', 'FAIN', 'Alerts', 'Recipient', 'Grant Program', 'Program Office',
    'Project Period', 'Status', 'GMS', 'GMO', 'PO', 'PAO',
  ]);
});

test('Grants rows link only the FAIN and recipient name and do not open a panel', () => {
  const html = renderToStaticMarkup(createElement(GrantsGrid, {
    caption: 'Grants',
    grants: [makeGrant()],
    rowHref: (id) => `/grants?grant=${id}`,
    plainCells: true,
  }));
  const links = [...html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].map(([, text]) =>
    text.replace(/<[^>]*>/g, '').trim(),
  );
  assert.deepEqual(links, ['FAIN-TEST-17', 'Example Recipient']);
  assert.doesNotMatch(html, /data-open-panel|data-open-href/);
});
