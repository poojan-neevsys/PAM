import test from 'node:test';
import assert from 'node:assert/strict';
import { ueiAlertForExpiry } from '../dist/nightlyAlertRefresh.js';

test('UEI expiry boundaries classify expired, expiring, and unalerted dates', () => {
  assert.equal(ueiAlertForExpiry('2026-12-17', '2026-12-18'), 'UEI Expired');
  assert.equal(ueiAlertForExpiry('2026-12-18', '2026-12-18'), 'UEI Expiring in 30 Days');
  assert.equal(ueiAlertForExpiry('2027-01-17', '2026-12-18'), 'UEI Expiring in 30 Days');
  assert.equal(ueiAlertForExpiry('2027-01-18', '2026-12-18'), null);
  assert.equal(ueiAlertForExpiry(undefined, '2026-12-18'), 'UEI Registration Missing');
});
