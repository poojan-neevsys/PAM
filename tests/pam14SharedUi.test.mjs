import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { PAM_CSS } from '../dist/layout.js';
import { ModalFrame } from '../dist/ModalFrame.js';
import { RecipientDetailTabs } from '../dist/GrantHistory.js';

test('shared shell removes the main card and keeps the grey page background', () => {
  assert.match(PAM_CSS, /main\{[^}]*background:transparent[^}]*border-radius:0[^}]*box-shadow:none[^}]*padding:0/);
  assert.match(PAM_CSS, /--page-bg:#F0F0F0/);
  assert.match(PAM_CSS, /body\{background:var\(--page-bg\)\}/);
});

test('tab rows have full-width rules and inactive tabs show the hover treatment', () => {
  const viewTabsRule = PAM_CSS.match(/\.view-tabs\{([^}]*)\}/)?.[1] ?? '';
  assert.match(viewTabsRule, /border-bottom:1px solid var\(--row-line\)/);
  assert.match(viewTabsRule, /width:100%/);
  assert.match(PAM_CSS, /\.record-tabs\{[^}]*border-bottom:1px solid var\(--row-line\)/);
  assert.match(PAM_CSS, /\.view-tabs a:hover\{[^}]*background:#F5F5F5[^}]*border-color:var\(--border\)/);
  assert.match(PAM_CSS, /\.record-tabs a:hover\{[^}]*background:#F5F5F5[^}]*border-color:var\(--border\)/);
});

test('recipient record tabs render normal-case labels and active-tab pointer styling', () => {
  const html = renderToStaticMarkup(RecipientDetailTabs({ name: 'Recipient', active: 'info' }));
  assert.match(html, /Recipient Information/);
  assert.match(html, />Contacts</);
  assert.match(html, />History</);
  assert.match(html, /aria-current="page"/);
  assert.match(PAM_CSS, /\.record-tabs a\[aria-current=page\]\{[^}]*background:var\(--brand\)[^}]*color:#fff/);
  assert.match(PAM_CSS, /\.record-tabs a\[aria-current=page\]::after\{[^}]*border-top:6px solid var\(--brand\)/);
});

test('shared action button styles include role=button links and the navy outlined variant', () => {
  assert.match(PAM_CSS, /\.btn-outline,a\[role=button\]\{[^}]*text-transform:uppercase/);
  assert.match(PAM_CSS, /\.btn-outline:hover,a\[role=button\]:hover\{/);
  assert.match(PAM_CSS, /\.btn-outline-brand\{[^}]*color:var\(--brand\)[^}]*border-color:var\(--brand\)/);
  assert.match(PAM_CSS, /\.btn-outline-brand:hover\{[^}]*box-shadow:/);
});

test('modal frame renders an accessible titled dialog with a close control and footer styling', () => {
  const html = renderToStaticMarkup(
    ModalFrame({ titleId: 'test-title', title: 'Dialog title', closeHref: '/back', children: 'Body' })
  );
  assert.match(html, /class="modal-overlay"/);
  assert.match(html, /role="dialog"[^>]*aria-modal="true"/);
  assert.match(html, /aria-labelledby="test-title"/);
  assert.match(html, /Dialog title/);
  assert.match(html, /aria-label="Close"/);
  assert.match(html, /×/);
  assert.match(PAM_CSS, /\.modal-overlay\{[^}]*background:rgba\(0,0,0,/);
  assert.match(PAM_CSS, /\.modal-dialog\{[^}]*background:var\(--card-bg\)/);
  assert.match(PAM_CSS, /\.modal-header\{[^}]*border-bottom:1px solid var\(--row-line\)/);
  assert.match(PAM_CSS, /\.modal-footer\{[^}]*justify-content:space-between[^}]*border-top:1px solid var\(--row-line\)/);
  assert.match(PAM_CSS, /\.modal-footer button\[type=submit\]\{[^}]*background:var\(--brand\)[^}]*text-transform:uppercase/);
});
