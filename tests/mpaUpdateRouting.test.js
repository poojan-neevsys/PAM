const test = require('node:test');
const assert = require('node:assert/strict');
const {
  isDocumentNumberFormat,
  isSubaccountFormat,
  validateUpdateRoutingValues,
} = require('../dist/mpaUpdateRouting.js');

test('routing formats accept BR-MPA-65 document and subaccount patterns', () => {
  assert.equal(isDocumentNumberFormat('12ABC1234C3'), true);
  assert.equal(isDocumentNumberFormat('123ABCD1234'), true);
  assert.equal(isDocumentNumberFormat('12A1234'), false);
  assert.equal(isSubaccountFormat('ABCD12'), true);
  assert.equal(isSubaccountFormat('12ABCD1234'), true);
  assert.equal(isSubaccountFormat('ABC12'), false);
});

test('routing validation trims selected values and requires both subaccount fields', () => {
  const result = validateUpdateRoutingValues({
    routingOption: 'subaccount',
    documentNumber: ' ignored ',
    subaccountNumber: ' ABCD12 ',
    payeeAccountNumber: ' PAYEE7 ',
    owners: [' owner@example.com '],
  });

  assert.deepEqual(result.errors, {});
  assert.deepEqual(result.values, {
    routingOption: 'subaccount',
    documentNumber: '',
    subaccountNumber: 'ABCD12',
    payeeAccountNumber: 'PAYEE7',
    owners: ['owner@example.com'],
  });

  const missing = validateUpdateRoutingValues({
    routingOption: 'subaccount',
    documentNumber: '',
    subaccountNumber: ' ',
    payeeAccountNumber: '',
    owners: [],
  });
  assert.equal(missing.errors.subaccountNumber, 'A value is required');
  assert.equal(missing.errors.payeeAccountNumber, 'A value is required');
});
