import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UEI_ALERT_EXPIRED,
  UEI_ALERT_EXPIRING_30,
  UEI_ALERT_EXPIRING_60,
  UEI_ALERT_EXPIRING_120,
  UEI_ALERT_REGISTRATION_MISSING,
  UEI_ALERT_TYPES,
  ueiAlertFor,
} from '../dist/recipientAlerts.js';

test('UEI alert names match the report labels and include all supported types', () => {
  assert.deepEqual([...UEI_ALERT_TYPES], [
    'UEI Expired',
    'UEI Exp 30 Days',
    'UEI Exp 60 Days',
    'UEI Exp 120 Days',
    'UEI Registration Missing',
  ]);
  assert.equal(UEI_ALERT_EXPIRED, 'UEI Expired');
  assert.equal(UEI_ALERT_EXPIRING_30, 'UEI Exp 30 Days');
  assert.equal(UEI_ALERT_EXPIRING_60, 'UEI Exp 60 Days');
  assert.equal(UEI_ALERT_EXPIRING_120, 'UEI Exp 120 Days');
  assert.equal(UEI_ALERT_REGISTRATION_MISSING, 'UEI Registration Missing');
});

test('UEI alert windows return the matching report labels at their boundaries', () => {
  assert.equal(ueiAlertFor(-1), 'UEI Expired');
  assert.equal(ueiAlertFor(0), 'UEI Expired');
  assert.equal(ueiAlertFor(1), 'UEI Exp 30 Days');
  assert.equal(ueiAlertFor(30), 'UEI Exp 30 Days');
  assert.equal(ueiAlertFor(31), 'UEI Exp 60 Days');
  assert.equal(ueiAlertFor(60), 'UEI Exp 60 Days');
  assert.equal(ueiAlertFor(61), 'UEI Exp 120 Days');
  assert.equal(ueiAlertFor(120), 'UEI Exp 120 Days');
  assert.equal(ueiAlertFor(121), null);
});
