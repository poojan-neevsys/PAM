import test from 'node:test';
import assert from 'node:assert/strict';
import { PAM_CSS } from '../src/layout.ts';

function contrastRatio(hex1, hex2) {
  const luminance = (hex) => {
    const channels = hex.match(/[0-9a-f]{2}/gi).map((value) => parseInt(value, 16) / 255);
    const linear = channels.map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  };
  const values = [luminance(hex1), luminance(hex2)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test('common interactive controls have visible focus indicators', () => {
  // Updated for AB#ST-025, AC2: the focus ring is the USWDS ring (4px solid #2491ff), which replaced the ST-023 outline.
  assert.match(PAM_CSS, /input:focus,select:focus,textarea:focus,button:focus-visible,a:focus-visible,summary:focus-visible\{outline:4px solid #2491ff/);
  assert.match(PAM_CSS, /\.topbar :focus-visible,thead th :focus-visible\{outline:2px solid #fff/);
});

test('muted and success text colors meet AA contrast on white', () => {
  assert.match(PAM_CSS, /--muted:#6B6B6B/);
  assert.match(PAM_CSS, /\[role=status\],\.success\{color:#2E6B2E\}/);
  assert.ok(contrastRatio('#6B6B6B', '#FFFFFF') >= 4.5);
  assert.ok(contrastRatio('#2E6B2E', '#FFFFFF') >= 4.5);
});
