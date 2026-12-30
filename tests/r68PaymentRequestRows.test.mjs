import assert from 'node:assert/strict';
import test from 'node:test';
import { PaymentRequestRows } from '../dist/Home.js';
import { FainLink } from '../dist/RecordLinks.js';

function walk(node) {
  if (Array.isArray(node)) return node.flatMap(walk);
  if (!node || typeof node !== 'object') return [];
  const current = node.type && node.props ? [node] : [];
  return current.concat(walk(node.props?.children));
}

function fainsFor(row) {
  return walk(PaymentRequestRows({ rows: [row] }))
    .filter((element) => element.type === FainLink)
    .map((element) => element.props.fain);
}

const request = (fain, fainValues) => ({
  id: 1,
  requestNumber: 'PR-1',
  alert: '',
  alertTags: [],
  fain,
  fainValues,
  recipient: 'Recipient',
  receivedDate: '2026-01-01',
  dueDate: '2026-02-01',
});

test('renders one FAIN link for each grant on payment request rows', () => {
  assert.deepEqual(fainsFor(request('22IN1234', ['22IN1234', '23IN5678'])), ['22IN1234', '23IN5678']);
});

test('keeps a single FAIN link for a one-grant request', () => {
  assert.deepEqual(fainsFor(request('22IN1234', ['22IN1234'])), ['22IN1234']);
});
