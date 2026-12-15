import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlPage, setNavContextSource } from '../src/layout.ts';

test('htmlPage includes the inactivity warning for a signed-in user', () => {
  setNavContextSource(() => ({ path: '/', userName: 'Ada', groups: [] }));
  const html = htmlPage('Contacts', '<main>Contacts</main>', '/');

  assert.match(html, /id="session-warning"/);
  assert.match(html, /Your session is about to end/);
  assert.match(html, /id="session-warning-stay"/);
  assert.match(html, /var IDLE=900000,WARN=120000/);
});

test('htmlPage omits the inactivity warning when no user is signed in', () => {
  setNavContextSource(() => ({ path: '/', userName: '', groups: [] }));
  const html = htmlPage('Contacts', '<main>Contacts</main>', '/');

  assert.doesNotMatch(html, /id="session-warning"/);
});
