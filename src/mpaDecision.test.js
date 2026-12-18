import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { recordPaymentRequestDecision } = require('../dist/mpaDecision.js');

test('rejects an unsupported decision source before opening storage', async () => {
  await assert.rejects(
    recordPaymentRequestDecision('', '', '', { name: '', email: '' }, {}, async () => {}, new Date(), 'Other'),
    /Invalid decision source\./
  );
});
