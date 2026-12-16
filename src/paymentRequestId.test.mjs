import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPaymentRequestId } from '../dist/mpaIntake.js';

test('formats the database ID and received date as the required payment request ID', () => {
  assert.equal(
    formatPaymentRequestId(123, new Date('2026-01-01T23:59:59.000Z')),
    'PA-00000123-20260101'
  );
});

test('formats the largest supported database ID as eight digits', () => {
  assert.equal(
    formatPaymentRequestId(99_999_999, new Date('2026-12-31T00:00:00.000Z')),
    'PA-99999999-20261231'
  );
});

test('rejects database IDs outside the supported eight-digit range', () => {
  for (const id of [0, -1, 100_000_000, 1.5]) {
    assert.throws(() => formatPaymentRequestId(id, new Date('2026-01-01T00:00:00.000Z')));
  }
});
