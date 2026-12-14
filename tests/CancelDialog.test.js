const test = require('node:test');
const assert = require('node:assert/strict');
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { CancelDialog, CANCEL_CONFIRM_TEXT } = require('../dist/CancelDialog.js');

test('CancelDialog renders the cancellation confirmation and controls', () => {
  const html = renderToStaticMarkup(
    createElement(CancelDialog, { requestRef: 'PA-12345678-20260101', reason: '' })
  ).replaceAll('&quot;', '"');

  assert.match(html, /Confirm Cancellation/);
  assert.ok(html.includes(CANCEL_CONFIRM_TEXT));
  assert.match(html, /Reason for Cancellation/);
  assert.match(html, /name="cancelReason"/);
  assert.match(html, />Cancel<\/a>/);
  assert.match(html, />Confirm<\/button>/);
});
