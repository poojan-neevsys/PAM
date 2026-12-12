import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const here = dirname(fileURLToPath(import.meta.url));

function loadAlerts() {
  const source = readFileSync(join(here, 'paymentRequestAlerts.ts'), 'utf8');
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const module = { exports: {} };
  new Function('exports', 'require', 'module', js)(module.exports, require, module);
  return module.exports;
}

test('Update Request accepts valid Other detail and normalizes a grouped currency amount', () => {
  const { validateUpdateRequestValues } = loadAlerts();
  const result = validateUpdateRequestValues({
    requestReason: 'Other',
    otherDetail: 'AB',
    requestedAmount: '$1,000.25',
  });
  assert.equal(result.errors.requestReason, undefined);
  assert.equal(result.errors.otherDetail, undefined);
  assert.equal(result.errors.requestedAmount, undefined);
  assert.equal(result.values.otherDetail, 'AB');
  assert.equal(result.values.requestedAmount, '1000.25');
});

test('Update Request requires reason and amount and rejects malformed amounts', () => {
  const { validateUpdateRequestValues, VALUE_REQUIRED_MESSAGE, REQUESTED_AMOUNT_INVALID_MESSAGE } = loadAlerts();
  const empty = validateUpdateRequestValues({ requestReason: '', otherDetail: '', requestedAmount: '' });
  assert.equal(empty.errors.requestReason, VALUE_REQUIRED_MESSAGE);
  assert.equal(empty.errors.requestedAmount, VALUE_REQUIRED_MESSAGE);

  for (const amount of ['1,2', '-1', 'not a number']) {
    const result = validateUpdateRequestValues({
      requestReason: 'Closed Grant Refund',
      otherDetail: '',
      requestedAmount: amount,
    });
    assert.equal(result.errors.requestedAmount, REQUESTED_AMOUNT_INVALID_MESSAGE);
  }

  const zero = validateUpdateRequestValues({
    requestReason: 'Closed Grant Refund',
    otherDetail: '',
    requestedAmount: '0',
  });
  assert.equal(zero.errors.requestedAmount, undefined);
});

test('Update Request requires Other detail to contain 2 through 32 characters', () => {
  const { validateUpdateRequestValues, OTHER_DETAIL_LENGTH_MESSAGE, VALUE_REQUIRED_MESSAGE } = loadAlerts();
  const empty = validateUpdateRequestValues({ requestReason: 'Other', otherDetail: '', requestedAmount: '0' });
  assert.equal(empty.errors.otherDetail, VALUE_REQUIRED_MESSAGE);

  const short = validateUpdateRequestValues({ requestReason: 'Other', otherDetail: 'A', requestedAmount: '0' });
  assert.equal(short.errors.otherDetail, OTHER_DETAIL_LENGTH_MESSAGE);

  const valid = validateUpdateRequestValues({
    requestReason: 'Other',
    otherDetail: 'A'.repeat(32),
    requestedAmount: '0',
  });
  assert.equal(valid.errors.otherDetail, undefined);
});