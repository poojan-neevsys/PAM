const test = require('node:test');
const assert = require('node:assert/strict');
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { CancelDialog } = require('../dist/CancelDialog.js');

test('CancelDialog associates validation errors with the reason field and preserves the entered reason', () => {
  const html = renderToStaticMarkup(
    createElement(CancelDialog, {
      requestRef: 'PA-12345678-20260101',
      reason: 'Too short',
      error: 'Reason for Reject action is required. Enter description between 8-255 characters in length.',
    })
  );

  assert.match(html, /name="cancelReason"/);
  assert.match(html, /aria-invalid="true"/);
  assert.match(html, /aria-describedby="cn-reason-error"/);
  assert.match(html, /id="cn-reason-error" role="alert"/);
  assert.ok(html.includes('Too short'));
  assert.ok(html.includes('Reason for Reject action is required. Enter description between 8-255 characters in length.'));
});
