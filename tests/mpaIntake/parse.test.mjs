import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMpaEmailDetails, readMpaRequestReasons } from '../../dist/mpaIntake/parse.js';

test('uses default request reasons when the setting is absent', () => {
  const reasons = readMpaRequestReasons({});
  assert.ok(reasons.includes('Return of Funds'));
  assert.equal(parseMpaEmailDetails('', 'Return of Funds').requestReason, 'Return of Funds');
});

test('finds document numbers at the start, in brackets, and in lowercase', () => {
  for (const text of ['2501INSCSS payment', '(2501INSCSS)', 'grant 2501inscss']) {
    assert.equal(parseMpaEmailDetails('', text).documentNumber, '2501INSCSS');
  }
});

test('prefers an uppercase document number over an earlier lowercase number', () => {
  assert.equal(parseMpaEmailDetails('', 'grant 2501inscss then 2501INSCSS').documentNumber, '2501INSCSS');
});

test('ignores a document-shaped number inside an email address', () => {
  assert.equal(parseMpaEmailDetails('', 'user@example.25IN1234.com').documentNumber, '');
});
