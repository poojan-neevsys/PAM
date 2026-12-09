import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRecipientContact } from '../src/contactStore.ts';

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

  assert.equal(errors.name, 'Enter the full name.');
  assert.equal(errors.organization, 'Enter the organization (recipient name or UEI).');
  assert.equal(errors.email, 'Enter a valid email address.');
});
