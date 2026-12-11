const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function makeElement(tagName = 'div') {
  const listeners = {};
  const element = {
    tagName,
    children: [],
    style: {},
    attributes: {},
    value: '',
    text: '',
    appendChild(child) { this.children.push(child); return child; },
    addEventListener(type, handler) { listeners[type] = handler; },
    dispatch(type, event = {}) { if (listeners[type]) listeners[type](event); },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
    getAttribute(name) { return this.attributes[name] ?? null; },
    focus() { this.focused = true; },
    showModal() { this.open = true; },
    close() { this.open = false; },
  };
  Object.defineProperty(element, 'textContent', {
    get() { return this.text + this.children.map((child) => child.textContent).join(''); },
    set(value) { this.text = String(value); this.children = []; },
  });
  return element;
}

function loadConfirmationScript() {
  const source = fs.readFileSync('src/EditGrantorAssignment.tsx', 'utf8');
  const match = source.match(/export const CONFIRM_ASSIGNMENT_SCRIPT = `([\s\S]*?)`;/);
  assert.ok(match, 'confirmation script is present');

  const dialog = makeElement('dialog');
  dialog.setAttribute('data-grant', 'FAIN-123');
  const body = makeElement();
  const back = makeElement('button');
  const save = makeElement('button');
  const rows = [
    { id: '1', role: 'GMS', action: 'Change', name: 'Changed Name' },
    { id: '2', role: 'GMO', action: 'Remove', name: 'Removed Name' },
    { id: '3', role: 'PO', action: 'Keep', name: 'Kept Name' },
  ];
  const inputs = new Map();
  const legends = rows.map((row) => {
    const fieldset = {
      querySelector(selector) {
        return selector.includes('name=id') ? { value: row.id } : null;
      },
    };
    const legend = makeElement('legend');
    legend.textContent = row.role;
    legend.parentNode = fieldset;
    inputs.set(`action-${row.id}`, { value: row.action });
    for (const [key, value] of Object.entries({ name: row.name, phone: '', email: '', start: '', end: '' })) {
      inputs.set(`${key}-${row.id}`, { value });
    }
    return legend;
  });
  let submitted = 0;
  const formListeners = {};
  const form = {
    addEventListener(type, handler) { formListeners[type] = handler; },
    querySelectorAll() { return legends; },
    querySelector(selector) {
      const action = selector.match(/name="action-(\d+)"/);
      if (action) return inputs.get(`action-${action[1]}`);
      const field = selector.match(/name="([a-z]+)-(\d+)"/);
      if (field) return inputs.get(`${field[1]}-${field[2]}`);
      return null;
    },
    submit() { submitted += 1; },
  };
  const elements = {
    'confirm-assignment': dialog,
    'confirm-assignment-body': body,
    'confirm-assignment-back': back,
    'confirm-assignment-save': save,
  };
  const document = {
    getElementById(id) { return elements[id]; },
    querySelector() { return form; },
    createElement(tag) { return makeElement(tag); },
  };
  vm.runInNewContext(match[1], { document });
  return { body, dialog, back, save, form, formListeners, submitted: () => submitted };
}

test('confirmation summarizes changed, removed, and kept assignments for the grant', () => {
  const state = loadConfirmationScript();
  let prevented = false;
  state.formListeners.submit({ preventDefault() { prevented = true; } });

  assert.equal(prevented, true);
  assert.equal(state.dialog.open, true);
  assert.match(state.body.textContent, /Grant FAIN-123/);
  assert.match(state.body.textContent, /Changed/);
  assert.match(state.body.textContent, /GMS - Name: Changed Name/);
  assert.match(state.body.textContent, /Removed/);
  assert.match(state.body.textContent, /GMO/);
  assert.match(state.body.textContent, /Kept/);
  assert.match(state.body.textContent, /PO - Name: Kept Name/);
});

test('Back closes the confirmation without submitting and Save submits the form', () => {
  const state = loadConfirmationScript();
  state.formListeners.submit({ preventDefault() {} });
  state.back.dispatch('click');
  assert.equal(state.dialog.open, false);
  assert.equal(state.submitted(), 0);

  const saveState = loadConfirmationScript();
  saveState.formListeners.submit({ preventDefault() {} });
  saveState.save.dispatch('click');
  assert.equal(saveState.submitted(), 1);
});
