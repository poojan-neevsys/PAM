import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlPage, PAM_CSS } from '../src/layout.ts';

test('shared page shell does not render a left sidebar', () => {
  const html = htmlPage('Example', '<main><h1>Example</h1></main>', '/example');
  assert.doesNotMatch(html, /class="sidebar"/);
  assert.match(html, /class="shell"><div class="content"/);
});

test('shared stylesheet lays out sub-page links as tabs', () => {
  assert.match(PAM_CSS, /\.view-tabs\{display:flex;flex-wrap:wrap;gap:12px/);
  assert.match(PAM_CSS, /\.view-tabs a\{[^}]*text-transform:uppercase/);
  assert.match(PAM_CSS, /\.view-tabs a\.active\{background:var\(--brand\);color:#fff\}/);
});
