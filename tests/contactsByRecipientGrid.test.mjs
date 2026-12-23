import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContactsByRecipient } from '../dist/ContactsByRecipient.js';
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
  assert.match(header, /justify-content:\s*space-between/);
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
