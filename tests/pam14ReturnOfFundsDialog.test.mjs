import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReturnOfFundsDialog, RETURN_OF_FUNDS_SCRIPT } from '../dist/ReturnOfFundsDialog.js';
import {
  RETURN_OF_FUNDS_CONFIRM_TEXT,
  RETURN_OF_FUNDS_OPTIONS,
  returnOfFundsConfirmText,
  validateUpdateRequestValues,
  REQUEST_REASONS,
  OTHER_REQUEST_REASON,
} from '../dist/paymentRequestAlerts.js';
import { UpdateRequestDialog } from '../dist/UpdateRequestDialog.js';

const render = (element) => renderToStaticMarkup(element);

test('Return of Funds uses the shared dialog and renders both required paragraphs with the requester email', () => {
  const email = 'requester@example.gov';
  const html = render(createElement(ReturnOfFundsDialog, {
    requestRef: 'PA-12345678-12345678',
    view: 'confirm',
    requesterEmail: email,
  })).replaceAll('&#x27;', "'"); // the markup encodes the apostrophe

  assert.match(html, /role="dialog"/);
  assert.ok(html.includes(returnOfFundsConfirmText(email)));
  assert.ok(html.includes(RETURN_OF_FUNDS_CONFIRM_TEXT));
});

test('Return of Funds Confirm is disabled without a response and enabled when one is selected', () => {
  const props = { requestRef: 'PA-12345678-12345678', view: 'confirm' };
  const withoutChoice = render(createElement(ReturnOfFundsDialog, props));
  const withChoice = render(createElement(ReturnOfFundsDialog, { ...props, selected: RETURN_OF_FUNDS_OPTIONS[0] }));

  assert.match(withoutChoice, /<button[^>]*\bdisabled(?:=|\s|>)/i);
  assert.doesNotMatch(withChoice, /<button[^>]*\bdisabled(?:=|\s|>)/i);
  assert.match(RETURN_OF_FUNDS_SCRIPT, /addEventListener\('change'/);
});

test('Update Request renders the required reason options, placeholder, and bounded Other Reason field', () => {
  const html = render(createElement(UpdateRequestDialog, {
    requestRef: 'PA-12345678-12345678',
    values: { requestReason: OTHER_REQUEST_REASON, otherDetail: 'Details', requestedAmount: '0' },
  }));

  assert.ok(html.includes('--- Select ---'));
  for (const reason of REQUEST_REASONS) assert.ok(html.includes(reason));
  assert.match(html, /name="otherDetail"[^>]*maxlength="32"|maxlength="32"[^>]*name="otherDetail"/i);
});

test('Other Reason accepts 2 through 32 characters and rejects values outside that range', () => {
  const valid = (otherDetail) => validateUpdateRequestValues({
    requestReason: OTHER_REQUEST_REASON,
    otherDetail,
    requestedAmount: '0',
  });

  assert.equal(valid('ab').errors.otherDetail, undefined);
  assert.equal(valid('x'.repeat(32)).errors.otherDetail, undefined);
  assert.ok(valid('a').errors.otherDetail);
  assert.ok(valid('x'.repeat(33)).errors.otherDetail);
});
