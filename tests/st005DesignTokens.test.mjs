import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PAM_CSS } = require('../dist/layout.js');
const root = PAM_CSS.match(/:root\{([^}]+)\}/)?.[1];

test('shared design tokens are declared once and consuming backgrounds use the shared variable', () => {
  assert.ok(root, 'PAM_CSS should contain its shared :root token block');
  const declarations = [...root.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]);
  for (const token of ['--brand', '--page-bg', '--card-bg', '--text']) {
    assert.equal(declarations.filter((name) => name === token).length, 1, `${token} should be declared once`);
  }

  assert.match(PAM_CSS, /\.topbar\{[^}]*background:var\(--brand\)/);
  assert.doesNotMatch(PAM_CSS, /\.report-tiles li\{[^}]*background:#fff/i);
});
