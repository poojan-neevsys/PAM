import test from 'node:test';
import assert from 'node:assert/strict';
import { filterDrawdownRows, parseDrawdownTab } from '../dist/drawdownAlerts.js';

const row = (id, po, pao) => ({ id, people: { PO: po, PAO: pao } });

test('drawdown tab defaults to active and recognizes all', () => {
  assert.equal(parseDrawdownTab(null), 'active');
  assert.equal(parseDrawdownTab('unexpected'), 'active');
  assert.equal(parseDrawdownTab('all'), 'all');
});

test('drawdown PO and PAO filters use OR within a filter and AND between filters', () => {
  const rows = [
    row('one', ['PO A'], ['PAO A']),
    row('two', ['PO B'], ['PAO A']),
    row('three', ['PO A'], ['PAO B']),
  ];
  const result = filterDrawdownRows(rows, { po: [' po a ', 'PO B'], pao: ['PAO A'] });
  assert.deepEqual(result.map((r) => r.id), ['one', 'two']);
});
