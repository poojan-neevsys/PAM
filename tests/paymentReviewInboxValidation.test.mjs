import test from 'node:test';
import assert from 'node:assert/strict';
import { validateInboxEmail } from '../src/paymentReviewInbox.ts';

const domain = 'acf.hhs.gov';
const message = 'Email must be a valid email address and have an "acf.hhs.gov" domain';

test('validateInboxEmail accepts the specified local-part characters and case-insensitive domain', () => {
  for (const email of [
    "A@acf.hhs.gov",
    "user.name+tag%&'_2-@ACF.HHS.GOV",
    'A.B.C@acf.hhs.gov'
  ]) {
    assert.equal(validateInboxEmail(email, domain), null, email);
  }
});

test('validateInboxEmail rejects empty, malformed, and non-ACF addresses with the required message', () => {
  for (const email of [
    '',
    '   ',
    '.user@acf.hhs.gov',
    'user.@acf.hhs.gov',
    'user..name@acf.hhs.gov',
    'user name@acf.hhs.gov',
    'user@example.gov',
    'user@acf.hhs.gov.example',
    ' user@acf.hhs.gov'
  ]) {
    assert.equal(validateInboxEmail(email, domain), message, email);
  }
});
