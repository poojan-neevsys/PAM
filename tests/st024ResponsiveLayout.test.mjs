import test from 'node:test';
import assert from 'node:assert/strict';
import { PAM_CSS } from '../src/layout.ts';

test('responsive stylesheet includes laptop-width overflow protections', () => {
  assert.match(PAM_CSS, /\.shell,\.content,main,\.home-cols,\.home-left,\.home-right\{min-width:0;max-width:100%\}/);
  assert.match(PAM_CSS, /td,th\{overflow-wrap:anywhere\}/);
  assert.match(PAM_CSS, /@media \(max-width:1366px\)/);
  assert.match(PAM_CSS, /\.home-cols\{flex-wrap:wrap\}/);
  assert.match(PAM_CSS, /\.topnav \.user-menu summary\{max-width:140px\}/);
});
