import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GrantProgramRoutingForm, PaymentReviewInboxes } from '../dist/PaymentReviewInboxes.js';
import { inboxEmailMessage, readInboxEmailDomain } from '../dist/paymentReviewInbox.js';

function renderForm(overrides = {}) {
  return renderToStaticMarkup(
    createElement(GrantProgramRoutingForm, {
      mode: 'edit',
      programs: [],
      program: 'Example Program',
      emails: ['one@acf.hhs.gov', 'two@acf.hhs.gov'],
      errors: {},
      ...overrides,
    })
  );
}

test('the inbox form renders as a modal alongside the grid', () => {
  const dialog = createElement(GrantProgramRoutingForm, {
    mode: 'add',
    programs: ['Example Program'],
    program: '',
    emails: [''],
    errors: {},
  });
  const html = renderToStaticMarkup(
    createElement(PaymentReviewInboxes, {
      groups: [],
      notice: '',
      dialog,
    })
  );

  assert.match(html, /role="dialog"/);
  assert.match(html, /All Payment Review Inboxes/);
  assert.match(html, /Add Inbox/);
});

test('the modal footer has CANCEL before SAVE and a close link to the grid', () => {
  const html = renderForm();
  const footer = html.match(/<footer class="modal-footer">[\s\S]*?<\/footer>/)?.[0];

  assert.ok(footer);
  assert.ok(footer.indexOf('CANCEL') < footer.indexOf('SAVE'));
  assert.match(html, /href="\/payment-review-inboxes"/);
});

test('the update header emphasizes the label rather than the program name', () => {
  const html = renderForm();
  assert.match(html, /<strong>Grant Program<\/strong>/);
  assert.match(html, /<strong>Grant Program<\/strong>\s*<br\s*\/?\s*>\s*Example Program/);
  assert.doesNotMatch(html, /<strong>Example Program<\/strong>/);
});

test('email rows use a table with an input and remove control in each row', () => {
  const html = renderForm();
  assert.match(html, /<th[^>]*>Email<\/th>/);
  assert.equal((html.match(/name="email"/g) ?? []).length, 2);
  assert.match(html, /name="step" value="remove:0"/);
  assert.match(html, /name="step" value="remove:1"/);
  assert.match(html, /<span aria-hidden="true" style="color:red">✕<\/span>/);
});

test('email rows omit per-row labels, hints, and row-limit text', () => {
  const html = renderForm();
  assert.doesNotMatch(html, /Owner email|Use an address in the|Up to 50 email addresses/);
});

test('Add New Email is exposed and styled as a link with a plus-circle icon', () => {
  const html = renderForm();
  assert.match(html, /name="step" value="add-email" role="link"/);
  assert.match(html, /<svg[^>]*aria-hidden="true"/);
  assert.match(html, /<span>Add New Email<\/span>/);
});

test('the inbox email domain defaults to acf.hhs.gov and uses the required validation message', () => {
  assert.equal(readInboxEmailDomain({}), 'acf.hhs.gov');
  assert.equal(readInboxEmailDomain({ PAM_MPA_INBOX_ALLOWED_DOMAIN: 'acf.hhs.gov' }), 'acf.hhs.gov');
  assert.equal(
    inboxEmailMessage('acf.hhs.gov'),
    'Email must be a valid email address and have an "acf.hhs.gov" domain'
  );
});
