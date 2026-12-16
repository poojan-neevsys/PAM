import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMpaEmailDetails } from '../dist/mpaIntake.js';

test('parses details across the subject and body and takes the first amount', () => {
  const details = parseMpaEmailDetails(
    'Payment request 12ABC1234C3',
    'Requested $125.50; not $9.00'
  );

  assert.equal(details.documentNumber, '12ABC1234C3');
  assert.equal(details.requestedAmount, '$125.50');
});

test('uses a non-discretionary document number when no discretionary number is present', () => {
  const details = parseMpaEmailDetails('Payment request', 'Grant 123ABCD5678');

  assert.equal(details.documentNumber, '123ABCD5678');
});

test('selects the first matching reason in the supplied list order', () => {
  const details = parseMpaEmailDetails(
    'Payment request',
    'The email mentions reason beta before reason alpha.',
    ['reason alpha', 'reason beta']
  );

  assert.equal(details.requestReason, 'reason alpha');
});
