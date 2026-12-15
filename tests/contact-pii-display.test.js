const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { GrantsGrid } = require('../dist/ContactsByGrant.js');

test('grant role cells show the contact name, email, and phone', () => {
  const grant = {
    id: 1,
    fain: 'FAIN-1',
    people: { GMS: ['Jane Doe'] },
  };
  const html = renderToStaticMarkup(React.createElement(GrantsGrid, {
    caption: 'Grants',
    grants: [grant],
    columns: ['GMS'],
    rowHref: (id) => `/grants?grant=${id}`,
    assignmentsByGrant: new Map([[1, [{ name: 'Jane Doe', role: 'GMS', email: 'jane@example.com', phone: '555-0100' }]]]),
  }));

  assert.match(html, /Jane Doe \(jane@example\.com, 555-0100\)/);
});

test('grant role cells show a dash when contact email or phone is not recorded', () => {
  const grant = {
    id: 2,
    fain: 'FAIN-2',
    people: { GMS: ['Alex Smith'] },
  };
  const html = renderToStaticMarkup(React.createElement(GrantsGrid, {
    caption: 'Grants',
    grants: [grant],
    columns: ['GMS'],
    rowHref: (id) => `/grants?grant=${id}`,
    assignmentsByGrant: new Map([[2, [{ name: 'Alex Smith', role: 'GMS', email: '', phone: '' }]]]),
  }));

  assert.match(html, /Alex Smith \(–, –\)/);
});
