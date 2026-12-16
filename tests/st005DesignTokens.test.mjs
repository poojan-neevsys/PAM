import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/layout.ts', import.meta.url), 'utf8');
const root = source.match(/:root\{([^}]+)\}/)?.[1];

 test('shared design tokens are declared once and consuming backgrounds use the shared variable', () => {
  assert.ok(root, 'PAM_CSS should contain its shared :root token block');
  const declarations = [...root.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]);
  for (const token of ['--brand', '--page-bg', '--card-bg', '--text']) {
    assert.equal(declarations.filter((name) => name === token).length, 1, `${token} should be declared once`);
  }

  assert.match(source, /\.topbar\{[^}]*background:var\(--brand\)/);
  assert.doesNotMatch(source, /\.report-tiles li\{[^}]*background:#fff/i);
});
