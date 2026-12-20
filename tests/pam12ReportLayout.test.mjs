import test from 'node:test';
import assert from 'node:assert/strict';
import { PAM_CSS } from '../dist/layout.js';

test('shared report layout places main and side sections in two columns', () => {
  assert.match(PAM_CSS, /\.report-cols\{[^}]*display:flex;[^}]*\}/);
  assert.match(PAM_CSS, /\.report-main\{flex:73 1 0;/);
  assert.match(PAM_CSS, /\.report-side\{flex:26 1 0;/);
});

test('summary tile styles support two tiles per row and a full-width total tile', () => {
  assert.match(PAM_CSS, /\.report-tiles li\{flex:0 0 calc\(50% - 8px\);/);
  assert.match(PAM_CSS, /\.report-tiles li\.tile-total\{flex:0 0 100%\}/);
});
