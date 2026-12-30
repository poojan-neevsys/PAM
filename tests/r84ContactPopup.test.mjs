import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AddRecipientContact } from '../dist/AddRecipientContact.js';
import { validateRecipientContact } from '../dist/stores/contactModel.js';
import { ContactDataStore } from '../dist/stores/contacts.js';

const state = {
  start: '', q: '', existing: false, name: '', organization: '', jobTitle: '', department: '',
  email: '', phone: '', roles: [], portalAccess: false, comment: '', grants: [],
};

function validInput() {
  return {
    name: 'Taylor Example', organization: 'Recipient', jobTitle: 'Coordinator', department: '',
    email: 'taylor@example.gov', phone: '123-456-7890', roles: ['Data Team Member'],
    portalAccess: false, comment: '',
  };
}

test('popup presents the requested fields and only the four offered roles', () => {
  const html = renderToStaticMarkup(createElement(AddRecipientContact, { step: 'popup', state }));
  for (const text of ['Add Contact', 'Full Name', 'Recipient', 'Role', 'Job Title', 'Email', 'Phone']) {
    assert.ok(html.includes(text), `missing ${text}`);
  }
  for (const role of ['Data Team Member', 'Finance Team Member', 'Program Team Member', 'Support Team Member']) {
    assert.ok(html.includes(role), `missing ${role}`);
  }
  assert.ok(html.indexOf('Full Name') < html.indexOf('Recipient'));
  assert.ok(html.indexOf('Recipient') < html.indexOf('Role'));
  assert.ok(html.indexOf('Role') < html.indexOf('Job Title'));
  assert.ok(html.indexOf('Job Title') < html.indexOf('Email'));
  assert.ok(html.indexOf('Email') < html.indexOf('Phone'));
  assert.ok(!html.includes('PI/PD'));
  assert.ok(!/\bAO\b/.test(html));
});

test('required contact fields receive validation errors when empty', () => {
  const errors = validateRecipientContact({
    ...validInput(), name: '', organization: '', email: '',
  });
  assert.equal(errors.name, 'A value is required');
  assert.equal(errors.organization, 'A value is required');
  assert.equal(errors.email, 'A value is required');
});

test('saving a valid contact allows no grants and stores its contact details', () => {
  const savedContacts = [];
  const assignments = [];
  const store = Object.create(ContactDataStore.prototype);
  store.resolveRecipient = () => 'Recipient';
  store.listGrantChoices = () => [{ id: 12, fain: 'FAIN-12', recipient: 'Recipient' }];
  store.hasPamContactRow = () => false;
  store.writeGrantHistory = () => {};
  store.db = {
    prepare(sql) {
      if (sql.startsWith('PRAGMA table_info')) return { all: () => [{ name: 'phone' }, { name: 'job_title' }, { name: 'role' }] };
      if (sql.startsWith('INSERT INTO contact')) return { run: (...args) => savedContacts.push(args) };
      if (sql.startsWith('INSERT INTO grant_assignment')) return { run: (...args) => assignments.push(args) };
      throw new Error(`Unexpected SQL in isolated test: ${sql}`);
    },
    exec() {},
  };

  const result = store.addRecipientContact(validInput(), []);
  assert.equal(result.ok, true);
  assert.equal(savedContacts.length, 1);
  assert.equal(savedContacts[0][0], 'Taylor Example');
  assert.equal(savedContacts[0][5], '(123) 456-7890');
  assert.equal(savedContacts[0][6], 'Coordinator');
  assert.equal(assignments.length, 0);
});

test('saving with a selected grant writes an assignment for that grant', () => {
  const assignments = [];
  const store = Object.create(ContactDataStore.prototype);
  store.resolveRecipient = () => 'Recipient';
  store.listGrantChoices = () => [{ id: 12, fain: 'FAIN-12', recipient: 'Recipient' }];
  store.hasPamContactRow = () => true;
  store.writeGrantHistory = () => {};
  store.db = {
    prepare(sql) {
      if (sql.startsWith('PRAGMA table_info')) return { all: () => [{ name: 'phone' }, { name: 'job_title' }, { name: 'role' }] };
      if (sql.startsWith('INSERT INTO grant_assignment')) return { run: (...args) => assignments.push(args) };
      throw new Error(`Unexpected SQL in isolated test: ${sql}`);
    },
    exec() {},
  };

  const result = store.addRecipientContact(validInput(), [12]);
  assert.equal(result.ok, true);
  assert.equal(assignments.length, 1);
  assert.equal(assignments[0][0], 12);
});
