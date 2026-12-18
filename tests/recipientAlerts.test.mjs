import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const module = { exports: require('../dist/recipientAlerts.js') };

test('ueiAlertFor assigns the inclusive window boundaries and excludes days beyond 120', () => {
  const { ueiAlertFor } = module.exports;
  assert.equal(ueiAlertFor(-1), 'UEI Expired');
  assert.equal(ueiAlertFor(0), 'UEI Expiring in 30 Days');
  assert.equal(ueiAlertFor(30), 'UEI Expiring in 30 Days');
  assert.equal(ueiAlertFor(31), 'UEI Expiring in 60 Days');
  assert.equal(ueiAlertFor(60), 'UEI Expiring in 60 Days');
  assert.equal(ueiAlertFor(61), 'UEI Expiring in 120 Days');
  assert.equal(ueiAlertFor(120), 'UEI Expiring in 120 Days');
  assert.equal(ueiAlertFor(121), null);
});
