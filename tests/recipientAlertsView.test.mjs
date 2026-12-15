import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRecipientAlertsView } from '../dist/recipientAlerts.js';

test('selecting the New Recipient view parses as new', () => {
  assert.equal(parseRecipientAlertsView('new'), 'new');
});

test('the Recipient Alerts report defaults to UEI for other or missing view values', () => {
  assert.equal(parseRecipientAlertsView(undefined), 'uei');
  assert.equal(parseRecipientAlertsView('unknown'), 'uei');
});
