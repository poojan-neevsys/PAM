import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { NIGHTLY_CHAIN_STEPS } = createRequire(import.meta.url)('../dist/nightlyChain.js');

test('nightly alert refresh is ordered after the HISTORY sync step', () => {
  const codes = NIGHTLY_CHAIN_STEPS.map((step) => step.code);
  const historyIndex = codes.indexOf('HISTORY');
  const alertIndex = codes.indexOf('ALERT_REFRESH');

  assert.notEqual(historyIndex, -1, 'HISTORY step should be present');
  assert.notEqual(alertIndex, -1, 'ALERT_REFRESH step should be present');
  assert.ok(historyIndex < alertIndex, 'alert refresh should follow HISTORY');
});
