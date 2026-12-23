import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContactsByRecipient, sortRecipientRows } from '../dist/ContactsByRecipient.js';
import { PAM_CSS } from '../dist/layout.js';
import { GRANT_ROLES } from '../dist/contactStore.js';

function renderRecipient({ name = 'Named Recipient', uei = 'UEI-123', people = {} } = {}) {
  const rolePeople = Object.fromEntries(GRANT_ROLES.map((role) => [role, people[role] ?? []]));
  return renderToStaticMarkup(
    React.createElement(ContactsByRecipient, {
      recipients: [{ name, uei, activeGrants: 0, people: rolePeople, grants: [] }],
    }),
  );
}

test('Recipient header shows an up arrow aligned at the right end', () => {
  const html = renderRecipient();
  const header = html.match(/<th\b[^>]*scope="col"[^>]*>[\s\S]*?<\/th>/)?.[0];
  assert.ok(header, 'Recipient column header should exist');
  assert.match(header, /Recipient/);
  assert.match(header, /(?:↑|&#x2191;)/);
  // The shared sort header: a link whose arrow the page style puts at the right end.
  assert.match(header, /<a class="sort-button"[^>]*>Recipient<span class="sort-arrow"/);
  assert.match(PAM_CSS, /a\.sort-button\{[^}]*justify-content:space-between/);
});

test('nameless recipient label is rendered as a link', () => {
  const html = renderRecipient({ name: '', uei: 'UEI-123' });
  assert.match(
    html,
    /<a\b[^>]*>\[No Recipient Name\] for UEI UEI-123<\/a>/,
  );
});

test('role cell lists every name on its own line without contact details or disclosure', () => {
  const firstRole = GRANT_ROLES[0];
  const html = renderRecipient({ people: { [firstRole]: ['Ada Example', 'Grace Hopper'] } });
  const body = html.match(/<tbody\b[^>]*>[\s\S]*?<\/tbody>/)?.[0] ?? '';
  const firstRow = body.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/)?.[0];
  assert.ok(firstRow, 'Recipient row should exist');
  const cells = [...firstRow.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((match) => match[1]);
  const roleCell = cells[1];
  assert.ok(roleCell, 'First role cell should exist');
  const names = [...roleCell.matchAll(/<span\b[^>]*>([^<]*)<\/span>/g)].map((match) => match[1]);
  assert.deepEqual(names, ['Ada Example', 'Grace Hopper']);
  assert.equal((roleCell.match(/display:\s*block/g) ?? []).length, 2);
  assert.doesNotMatch(roleCell, /show more|@|\(.*?,.*?\)/i);
});

test('every Contacts By Recipient column sorts the full list, blanks last both ways', () => {
  const people = (GMS) => ({ GMS, GMO: [], PO: [], PAO: [], AO: [], 'PI/PD': [] });
  const rows = [
    { name: 'B', activeGrants: 10, people: people([]), grants: [] },
    { name: 'a', activeGrants: 9, people: people(['Zed']), grants: [] },
    { name: 'C', activeGrants: 2, people: people(['Amy']), grants: [] },
  ];
  const names = (key, dir) => sortRecipientRows(rows, { key, dir }).map((r) => r.name).join('');
  assert.equal(names('recipient', 'asc') + names('recipient', 'desc'), 'aBCCBa');
  assert.equal(names('activeGrants', 'asc') + names('activeGrants', 'desc'), 'CaBBaC');
  assert.equal(names('GMS', 'asc') + names('GMS', 'desc'), 'CaBaCB');
});
