import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../src/layout.ts', import.meta.url), 'utf8');
const match = source.match(/export const PAM_CSS = `([\s\S]*?)`;/);
assert.ok(match, 'PAM_CSS stylesheet is present');
const css = match[1];

test('page background uses the #F0F0F0 token', () => {
  assert.match(css, /:root\{[^}]*--page-bg:#F0F0F0/);
  assert.match(css, /body\{background:var\(--page-bg\)\}/);
});

test('page titles use 20px bold #222222 styling', () => {
  assert.match(css, /:root\{[^}]*--title:#222222/);
  assert.match(css, /h1\{[^}]*font-size:20px[^}]*font-weight:700[^}]*color:var\(--title\)/);
});

test('card titles use the required size, color, and rule', () => {
  assert.match(css, /:root\{[^}]*--brand:#264A64[^}]*--card-bg:#FFFFFF[^}]*--rule:#E5E5E5/);
  assert.match(css, /\.card\{[^}]*background:var\(--card-bg\)/);
  assert.match(css, /\.card h2\{[^}]*font-size:18px[^}]*color:var\(--brand\)[^}]*border-bottom:1px solid var\(--rule\)/);
});
