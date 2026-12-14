const test = require('node:test');
const assert = require('node:assert/strict');
const { queryFor } = require('./dist/ContactsByGrant.js');

test('queryFor keeps record context and encodes it alongside filters and selected grant', () => {
  const query = queryFor({ region: 'North East', gms: 'A&B' }, 42, { value: 'Program / One' });
  const params = new URLSearchParams(query.slice(1));

  assert.equal(params.get('value'), 'Program / One');
  assert.equal(params.get('region'), 'North East');
  assert.equal(params.get('gms'), 'A&B');
  assert.equal(params.get('grant'), '42');
});

test('queryFor omits empty filters and returns an empty string when there is no context', () => {
  assert.equal(queryFor({ region: '' }), '');
});
