import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';

const source = await readFile(new URL('../src/layout.ts', import.meta.url), 'utf8');

test('the shared shell defines the top navigation and caret menu styling', () => {
  assert.match(source, /\.topnav summary::after\{content:""/);
  assert.match(source, /\.topnav details\[open\]>summary::after/);
  assert.match(source, /\.topnav summary\.active\{font-weight:700;border-bottom-color:#fff\}/);
});

test('the user menu includes an initials avatar and the signed-in user name', () => {
  assert.match(source, /function initialsOf\(name: string\)/);
  assert.match(source, /class="avatar" aria-hidden="true">\$\{initialsOf\(ctx\.userName\)\}/);
  assert.match(source, /class="visually-hidden">\$\{esc\(ctx\.userName\)\}/);
});

test('the environment banner is omitted for production and styled as an 8px green strip', () => {
  assert.match(source, /return \(env \?\? ''\)\.trim\(\)\.toLowerCase\(\) === 'production'/);
  assert.match(source, /\.test-banner\{height:8px;line-height:8px;background:var\(--test-banner\)/);
});
