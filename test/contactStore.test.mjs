import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRecipientContact } from '../dist/contactStore.js';

const validInput = {
  name: 'Jordan Example',
  organization: 'Example Recipient',
  jobTitle: 'Director',
  department: 'Programs',
  email: 'jordan@example.org',
  phone: '',
  roles: ['AO'],
  portalAccess: false,
  comment: '',
};

test('validateRecipientContact accepts a valid contact', () => {
  assert.deepEqual(validateRecipientContact(validInput), {});
});

test('validateRecipientContact reports missing required fields and invalid email', () => {
  const errors = validateRecipientContact({
    ...validInput,
    name: ' ',
    organization: '',
    email: 'not-an-email',
  });

  // ST-037 (VAL-15, VAL-16, VAL-17) messages.
  assert.equal(errors.name, 'A value is required');
  assert.equal(errors.organization, 'A value is required');
  assert.equal(errors.email, 'Email must be a valid email address');
});
