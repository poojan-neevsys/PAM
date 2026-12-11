const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { SEND_EMAIL_SCRIPT } = require('../dist/SendEmail.js');

function makeElement(value = '') {
  return {
    value,
    innerText: '',
    innerHTML: '',
    textContent: '',
    disabled: false,
    attributes: {},
    listeners: {},
    addEventListener(name, callback) { this.listeners[name] = callback; },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
  };
}

function runValidationScript({ to = '', subject = '', body = '' } = {}) {
  const elements = {
    'email-to': makeElement(to),
    'email-to-error': makeElement(),
    'email-subject': makeElement(subject),
    'email-subject-error': makeElement(),
    'email-body-editor': makeElement(),
    'email-body-error': makeElement(),
    'email-body': makeElement(),
    'email-send': makeElement(),
    'email-form': makeElement(),
  };
  elements['email-body-editor'].innerText = body;
  const document = {
    getElementById(id) { return elements[id] ?? null; },
    querySelectorAll() { return []; },
  };
  vm.runInNewContext(SEND_EMAIL_SCRIPT, { document });
  return elements;
}

test('To blur reports invalid addresses and clears the error for valid addresses', () => {
  const elements = runValidationScript({ to: 'not-an-address' });
  elements['email-to'].listeners.blur();
  assert.equal(elements['email-to-error'].textContent, 'Email must be a valid email address');
  assert.equal(elements['email-to'].attributes['aria-invalid'], 'true');

  elements['email-to'].value = 'first@example.com; second@example.org';
  elements['email-to'].listeners.blur();
  assert.equal(elements['email-to-error'].textContent, '');
  assert.equal('aria-invalid' in elements['email-to'].attributes, false);
});

test('Subject and Body blur report required errors for empty values', () => {
  const elements = runValidationScript({ subject: '  ', body: '  ' });
  elements['email-subject'].listeners.blur();
  elements['email-body-editor'].listeners.blur();
  assert.equal(elements['email-subject-error'].textContent, 'A value is required');
  assert.equal(elements['email-body-error'].textContent, 'A value is required');
});
