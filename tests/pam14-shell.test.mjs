import assert from 'node:assert/strict';
import test from 'node:test';
import { htmlPage, PAM_CSS, setNavContextSource, topNav } from '../dist/layout.js';

test('shared shell omits environment banners and starts with the top bar', () => {
  const html = htmlPage('Title', '<main>Body</main>', '/home');
  assert.doesNotMatch(html, /ACF (?:TEST|DEVELOPMENT) ENVIRONMENT/);
  assert.match(html, /<body><header class="topbar">/);
});

test('shared shell renders the inset two-line wordmark', () => {
  const html = htmlPage('Title', '<main>Body</main>', '/home');
  assert.match(html, /class="brand-top"[^>]*>ADMINISTRATION FOR</);
  assert.match(html, /class="brand-main"[^>]*>CHILDREN/);
  assert.match(html, /class="brand-amp"[^>]*>&amp;<\/span>/);
  assert.match(PAM_CSS, /\.topbar\{[^}]*padding:0 var\(--s2\) 0 12px/s);
  assert.match(PAM_CSS, /\.topbar \.brand \.brand-main\{[^}]*font-stretch:condensed/s);
  assert.match(PAM_CSS, /\.topbar \.brand \.brand-amp\{[^}]*cursive/s);
});

test('active top-level items are bold and use a short underline; menu chevrons and dropdown hover are styled', () => {
  assert.match(PAM_CSS, /\.topnav a\.active,\.topnav details\.active>summary\{font-weight:700\}/);
  assert.match(PAM_CSS, /\.topnav a::before,\.topnav summary::before\{[^}]*bottom:12px;height:2px/s);
  assert.match(PAM_CSS, /\.topnav summary::after\{content:"˅"/);
  assert.match(PAM_CSS, /\.topnav details\[open\]>summary::after\{content:"˄"\}/);
  assert.match(PAM_CSS, /\.topnav \.menu a:hover\{font-weight:700\}/);
});

test('payment review inboxes marks Management current, not Home or Payment Requests', () => {
  setNavContextSource(() => ({ path: '/payment-review-inboxes', userName: '', groups: ['OGM_TECH_USERS', 'FEATURE_MPA'] }));
  try {
    const html = topNav('/payment-review-inboxes');
    assert.match(html, /<details class="nav-menu active"><summary>Management<\/summary>/);
    assert.doesNotMatch(html, /<details class="nav-menu active"><summary>Home<\/summary>/);
    assert.doesNotMatch(html, /<a href="\/payment-requests"[^>]*aria-current="page"/);
  } finally {
    setNavContextSource(() => undefined);
  }
});