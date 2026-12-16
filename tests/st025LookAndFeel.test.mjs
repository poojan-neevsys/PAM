import test from 'node:test';
import assert from 'node:assert/strict';
import { PAM_CSS } from '../src/layout.ts';

test('shared styles use the navy header and USWDS-inspired defaults', () => {
  assert.match(PAM_CSS, /\.topbar\{[^}]*background:#264A67/);
  assert.match(PAM_CSS, /font-family:"Public Sans Web","Public Sans","Helvetica Neue",Helvetica,Roboto,Arial,sans-serif/);
  assert.match(PAM_CSS, /input:focus,select:focus,textarea:focus,button:focus-visible,a:focus-visible,summary:focus-visible\{outline:4px solid #2491ff;outline-offset:0\}/);
});