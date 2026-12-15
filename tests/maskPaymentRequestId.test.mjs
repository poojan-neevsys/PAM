import test from 'node:test';
import assert from 'node:assert/strict';
import { maskPaymentRequestId, maskPaymentRequestIdsInText } from '../src/paymentRequestMask.ts';

test('masks the database ID segment of a well-formed Payment Request ID', () => {
  assert.equal(maskPaymentRequestId('PA-00000123-20261215'), 'PA-********-20261215');
});

test('masks Payment Request IDs embedded in text and leaves surrounding text intact', () => {
  assert.equal(
    maskPaymentRequestIdsInText('Request PA-00000123-20261215 is ready.'),
    'Request PA-********-20261215 is ready.'
  );
});
