import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { contactsShell, homeShell, setNavContextSource } from '../dist/layout.js';
import { noAccessPage } from '../dist/signInPages.js';

afterEach(() => {
  setNavContextSource(() => undefined);
});

test('home and contacts shells include the CSRF token when the request context has one', () => {
  setNavContextSource(() => ({ path: '/', userName: '', groups: [], csrfToken: 'token&"' }));

  for (const html of [homeShell('Home', '<main></main>'), contactsShell('Contacts', '<main></main>')]) {
    assert.match(html, /<meta name="csrf-token" content="token&amp;&quot;">/);
    assert.match(html, /headers\.set\('x-csrf-token',tok\)/);
  }
});

test('home and contacts shells omit the CSRF additions when no token is available', () => {
  setNavContextSource(() => ({ path: '/', userName: '', groups: [] }));

  for (const html of [homeShell('Home', '<main></main>'), contactsShell('Contacts', '<main></main>')]) {
    assert.doesNotMatch(html, /name="csrf-token"/);
    assert.doesNotMatch(html, /headers\.set\('x-csrf-token',tok\)/);
  }
});

test('no-access page displays an escaped configured mailbox and rejects an empty mailbox', () => {
  const html = noAccessPage('help&ops@example.org');
  assert.match(html, /mailto:help&amp;ops@example\.org/);
  assert.match(html, />help&amp;ops@example\.org</);
  assert.throws(() => noAccessPage('  '), /pam\.support\.mailbox is not configured/);
});
