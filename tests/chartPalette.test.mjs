import test from 'node:test';
import assert from 'node:assert/strict';
import { CHART_PALETTE, chartColor } from '../src/chartPalette.ts';

test('chartColor selects palette colors by position and wraps after the palette ends', () => {
  assert.equal(chartColor('First', 0), '#507847');
  assert.equal(chartColor('Second', 1), '#82C272');
  assert.equal(chartColor('After palette', CHART_PALETTE.length), '#507847');
});

test('chartColor uses grey for cancelled and past-end-date segments regardless of case', () => {
  assert.equal(chartColor('Cancelled', 0), '#9D9D9D');
  assert.equal(chartColor('NCC Past End Date', 1), '#9D9D9D');
});

test('chartColor preserves the specified UEI line colors', () => {
  assert.equal(chartColor('UEI Expired', 0, true), '#B50909');
  assert.equal(chartColor('UEI Expiring in 120 Days', 1, true), '#FFBE2E');
  assert.equal(chartColor('UEI Expiring in 60 Days', 2, true), '#00BDE3');
  assert.equal(chartColor('UEI Expiring in 30 Days', 3, true), '#9D9D9D');
});
