import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPhone, validateRecipientContact } from '../dist/contactStore.js';

const validContact = (overrides = {}) => ({
  name: 'Alex Example',
  organization: 'Example Organization',
  jobTitle: '',
  department: '',
  email: 'alex@example.com',
  phone: '',
  roles: [],
  portalAccess: false,
  comment: '',
  ...overrides,
});

test('required contact fields return the specified required message', () => {
  const errors = validateRecipientContact(validContact({ name: ' ', organization: '', email: '' }));
  assert.equal(errors.name, 'A value is required');
  assert.equal(errors.organization, 'A value is required');
  assert.equal(errors.email, 'A value is required');
});

test('full name rejects characters outside the allowed set', () => {
  const errors = validateRecipientContact(validContact({ name: 'Alex_Example' }));
  assert.equal(errors.name, 'Enter a valid name');
});

test('email rejects values outside the specified pattern and values over 255 characters', () => {
  assert.equal(
    validateRecipientContact(validContact({ email: ' alex@example.com ' })).email,
    'Email must be a valid email address'
  );
  const tooLong = `${'a'.repeat(251)}@b.co`;
  assert.equal(tooLong.length, 256);
  assert.equal(
    validateRecipientContact(validContact({ email: tooLong })).email,
    'Email must be a valid email address'
  );
});

test('phone is optional, rejects invalid values, and formats a valid phone with an extension', () => {
  assert.equal(validateRecipientContact(validContact()).phone, undefined);
  assert.equal(
    validateRecipientContact(validContact({ phone: '123-111-222' })).phone,
    'Enter a valid phone number'
  );
  assert.equal(formatPhone('(123) 111-2222 ext. 1234'), '(123) 111-2222 EXT. 1234');
});
