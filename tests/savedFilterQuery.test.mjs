import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { savedFilterQuery } = require('../dist/ContactsByGrant.js');

test('savedFilterQuery adds default statuses when the saved filter omits status', () => {
  const query = new URLSearchParams(savedFilterQuery({ region: ['West'] }).slice(1));
  // AB#PAM-11, criterion 7 (AC7): the Status filter starts as Open, Pending, Re-opened.
  assert.deepEqual(query.getAll('status'), ['Open', 'Pending', 'Reopened']);
  assert.deepEqual(query.getAll('region'), ['West']);
});

test('savedFilterQuery preserves an explicitly selected status without adding defaults', () => {
  const query = new URLSearchParams(savedFilterQuery({ status: ['Closed'] }).slice(1));
  assert.deepEqual(query.getAll('status'), ['Closed']);
});

test('savedFilterQuery preserves an explicitly empty status selection', () => {
  const query = new URLSearchParams(savedFilterQuery({ status: [] }).slice(1));
  assert.deepEqual(query.getAll('status'), ['']);
});
