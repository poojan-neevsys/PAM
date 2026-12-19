import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GrantProgramRoutingForm, PaymentReviewInboxes } from '../dist/PaymentReviewInboxes.js';
import { saveGrantProgramInboxes } from '../dist/paymentReviewInbox.js';

const render = (element) => renderToStaticMarkup(element);

test('AC1: renders each inbox program, owner emails on separate lines, and an edit control', () => {
  const html = render(
    createElement(PaymentReviewInboxes, {
      groups: [{ grantProgram: 'TEST - Example Program', emails: ['owner1@example.gov', 'owner2@example.gov'], lastUpdatedBy: '', lastUpdatedAt: '' }],
      notice: '',
      canChange: true,
    })
  );
  assert.match(html, /<th scope="row">TEST - Example Program<\/th>/);
  assert.match(html, /<div>owner1@example\.gov<\/div><div>owner2@example\.gov<\/div>/);
  assert.match(html, /Update Inbox Address for TEST - Example Program/);
});

test('AC2: update form exposes remove, add-email, and save actions', () => {
  const html = render(
    createElement(GrantProgramRoutingForm, {
      mode: 'edit',
      programs: [],
      program: 'TEST - Example Program',
      emails: ['owner1@example.gov', 'owner2@example.gov'],
      errors: {},
      domain: 'example.gov',
    })
  );
  assert.match(html, /Update Inbox Address/);
  assert.match(html, /value="remove:0"/);
  assert.match(html, /\+ Add New Email/);
  assert.match(html, />Save<\/button>/);
});

test('AC3: add form offers the supplied eligible program choices', () => {
  const html = render(
    createElement(GrantProgramRoutingForm, {
      mode: 'add',
      programs: ['TEST - Eligible Program'],
      program: '',
      emails: [''],
      errors: {},
      domain: 'example.gov',
    })
  );
  assert.match(html, /Add Inbox/);
  assert.match(html, /<select[^>]*required/);
  assert.match(html, /<option value="TEST - Eligible Program">TEST - Eligible Program<\/option>/);
});

test('AC4: save rejects an owner email outside the allowed domain with a clear error', () => {
  const result = saveGrantProgramInboxes(
    '/path-that-is-not-opened-for-invalid-input',
    'add',
    { grantProgram: 'TEST - Example Program', emails: ['owner@outside.example'] },
    { name: 'Test User', email: 'user@example.gov' },
    'example.gov'
  );
  assert.equal(result.ok, false);
  assert.match(result.errors['email-0'], /valid email address.*example\.gov"? domain/);
});
