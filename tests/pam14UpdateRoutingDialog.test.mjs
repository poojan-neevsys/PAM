import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { runInNewContext } from 'node:vm';
import { PAM_CSS } from '../dist/layout.js';
import { ActionCompletedToast, UPDATE_ROUTING_SCRIPT, UpdateRoutingDialog } from '../dist/UpdateRoutingDialog.js';

const values = {
  routingOption: '',
  documentNumber: '2601INSCSS',
  subaccountNumber: 'ABCD12',
  payeeAccountNumber: 'PAYEE1',
  owners: ['owner@example.gov'],
};

function renderDialog(view, overrides = {}) {
  return renderToStaticMarkup(
    createElement(UpdateRoutingDialog, {
      requestRef: 'PA-20260101-12345678',
      view,
      values,
      ...overrides,
    })
  );
}

test('choose view uses the shared Update Routing modal and required routing options', () => {
  const html = renderDialog('choose');
  assert.match(html, /Update Routing/);
  assert.match(html, /<strong>Select Routing Option \*<\/strong>/);
  assert.match(html, /Document Number/);
  assert.match(html, /Sub Account and Payee Account Numbers/);
});

test('choose view shows only the selected option fields, and the routing script responds to radio changes', () => {
  const html = renderDialog('choose', { values: { ...values, routingOption: 'documentNumber' } });
  assert.match(html, /data-routing-option="documentNumber"(?! hidden)/);
  assert.match(html, /data-routing-option="subaccount" hidden=""/);
  assert.match(html, /Document Number \*/);
  assert.match(html, /Subaccount Number \*/);
  assert.match(html, /Payee Account Number \*/);

  const radios = [
    { value: 'documentNumber', checked: false, addEventListener(type, fn) { this.change = fn; } },
    { value: 'subaccount', checked: false, addEventListener(type, fn) { this.change = fn; } },
  ];
  const fields = [
    { option: 'documentNumber', hidden: false, getAttribute() { return this.option; } },
    { option: 'subaccount', hidden: false, getAttribute() { return this.option; } },
  ];
  const document = {
    querySelectorAll(selector) {
      return selector === 'input[name=routingOption]' ? radios : fields;
    },
  };
  runInNewContext(UPDATE_ROUTING_SCRIPT, { document });
  assert.equal(fields[0].hidden, true);
  assert.equal(fields[1].hidden, true);
  radios[1].checked = true;
  radios[1].change();
  assert.equal(fields[0].hidden, true);
  assert.equal(fields[1].hidden, false);
  // The boxes of the hidden option are disabled, so they are not sent.
  assert.equal(fields[0].disabled, true);
  assert.equal(fields[1].disabled, false);
});

test('radios sit next to their label, hidden rows stay hidden, and small buttons are outlined', () => {
  assert.match(PAM_CSS, /input\[type=radio\]\{width:auto!important;min-width:0!important;/);
  assert.match(PAM_CSS, /\[hidden\]\{display:none!important\}/);
  assert.match(PAM_CSS, /p>br\{display:none\}/);
  assert.match(renderDialog('choose'), /value="add-owner" class="btn-outline"/);
  assert.match(renderDialog('confirm'), /value="back" class="btn-outline"/);
});

test('confirmation view renders its title, explanation, provided number, and linked information', () => {
  const match = {
    documentNumber: '2601INSCSS',
    grants: [{ fain: '2601INSCSS', budgetPeriod: '2026-09-30', pmsStatus: 'Active', recipient: 'Example Recipient' }],
  };
  const html = renderDialog('confirm', { values: { ...values, routingOption: 'documentNumber' }, match });
  assert.match(html, /Confirm Update Routing/);
  assert.match(html, /Based on your provided Document Number, the Payment Request will be routed to the following grant and recipient:/);
  assert.match(html, /Your Provided Document Number/);
  assert.match(html, /2601INSCSS/);
  assert.match(html, /Linked Information/);
  assert.match(html, /Grant Number/);
  assert.match(html, /Budget Period/);
  assert.match(html, /2026-09-30/);
  assert.match(html, /PMS Status/);
  assert.match(html, /Active/);
  assert.match(html, /Recipient/);
  assert.match(html, /Example Recipient/);
  assert.match(html, /Owner\(s\)/);
  assert.match(html, /owner@example\.gov/);
  const buttons = [...html.matchAll(/<button\b[^>]*name="step"[^>]*>([^<]*)<\/button>/g)].map((match) => match[1]);
  assert.deepEqual(buttons, ['Back', 'Confirm']);
});

test('action-completed toast is exposed as a status message', () => {
  const html = renderToStaticMarkup(createElement(ActionCompletedToast));
  assert.match(html, /role="status"/);
  assert.match(html, /Action completed/);
});
