import test from 'node:test';
import assert from 'node:assert/strict';
import { isBeforePamDataStart } from '../src/grantDataScope.ts';

test('isBeforePamDataStart excludes dates before the cutoff only', () => {
  assert.equal(isBeforePamDataStart('2019-09-30'), true);
  assert.equal(isBeforePamDataStart('2019-10-01'), false);
  assert.equal(isBeforePamDataStart('2020-01-15'), false);
});

test('isBeforePamDataStart reads the calendar date before an optional time', () => {
  assert.equal(isBeforePamDataStart('2019-09-30T23:59:59Z'), true);
  assert.equal(isBeforePamDataStart('2019-10-01 00:00:00'), false);
});
