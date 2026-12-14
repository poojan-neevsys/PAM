const assert = require('node:assert/strict');
const test = require('node:test');
const { setNavContextSource, topNav } = require('../dist/layout.js');

test('the selected Grants section is marked current in the top navigation', () => {
  setNavContextSource(() => ({ path: '/grants/12', userName: 'A User', groups: [] }));
  const nav = topNav('/');
  assert.match(nav, /href="\/grants" aria-current="page" class="active">Grants<\/a>/);
});
