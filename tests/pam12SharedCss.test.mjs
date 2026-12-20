import test from 'node:test';
import assert from 'node:assert/strict';
import { PAM_CSS } from '../dist/layout.js';

function declarations(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = PAM_CSS.match(new RegExp(`(?:^|\\n)${escaped}\\{([^}]*)\\}`));
  assert.ok(match, `missing CSS rule for ${selector}`);
  return match[1];
}

test('AC1: shared page, card and grid text use the specified sizes', () => {
  assert.match(declarations('body'), /(?:^|;)font-size:11px(?:;|$)/);
  assert.match(declarations('h1'), /(?:^|;)font-size:20px(?:;|$)/);
  assert.match(declarations('h2'), /(?:^|;)font-size:18px(?:;|$)/);
  assert.match(declarations('thead th'), /(?:^|;)font-size:11px(?:;|$)/);
  assert.match(declarations('table td'), /(?:^|;)font-size:11px(?:;|$)/);
  assert.match(declarations('tbody th[scope=row]'), /(?:^|;)font-size:11px(?:;|$)/);
  assert.doesNotMatch(declarations('main.recipients-page'), /(?:^|;)font-size:12px(?:;|$)/);
});

test('AC2: cards retain the shared padding, margin and column spacing', () => {
  const card = declarations('.card');
  assert.match(card, /(?:^|;)padding:12px(?:;|$)/);
  assert.match(card, /(?:^|;)margin-bottom:12px(?:;|$)/);
  assert.match(declarations('.report-cols'), /(?:^|;)gap:12px(?:;|$)/);
});

test('AC3: filter, button and card rows can wrap with minimum sizing', () => {
  assert.match(declarations('.report-cols'), /(?:^|;)flex-wrap:wrap(?:;|$)/);
  assert.match(declarations('.report-main'), /(?:^|;)min-width:280px(?:;|$)/);
  assert.match(declarations('.side-split'), /(?:^|;)flex-wrap:wrap(?:;|$)/);
  assert.match(declarations('.side-split-main'), /(?:^|;)min-width:360px(?:;|$)/);
  assert.match(declarations('div[role=group]'), /(?:^|;)flex-wrap:wrap(?:;|$)/);
  assert.match(declarations('form[aria-label=Filters]'), /(?:^|;)display:flex(?:;|$)/);
  assert.match(declarations('body.contacts-shell main.recipients-page form[aria-label=Filters]'), /(?:^|;)flex-wrap:wrap(?:;|$)/);
  assert.match(declarations('body.contacts-shell main.recipients-page form[aria-label=Filters] p'), /(?:^|;)min-width:160px(?:;|$)/);
});
