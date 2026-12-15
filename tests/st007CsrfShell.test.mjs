import test from 'node:test';
import assert from 'node:assert/strict';
import { contactsShell, homeShell, htmlPage, setNavContextSource } from '../src/layout.ts';

const context = {
  path: '/',
  userName: 'Test User',
  groups: [],
  csrfToken: 'unit-test-csrf-token',
};

const shells = [
  ['htmlPage', () => htmlPage('Test', '<main>Body</main>', '/')],
  ['homeShell', () => homeShell('Test', '<main>Body</main>')],
  ['contactsShell', () => contactsShell('Test', '<main>Body</main>')],
];

for (const [name, render] of shells) {
  test(`${name} exposes the signed-in user's CSRF token to page requests`, () => {
    setNavContextSource(() => context);
    const html = render();
    assert.match(html, /<meta name="csrf-token" content="unit-test-csrf-token">/);
    assert.match(html, /x-csrf-token/);
    assert.match(html, /name='_csrf'|name=\"_csrf\"/);
  });
}
