import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countObligationBuckets,
  obligationBucket,
  parseObligationKey,
} from '../src/grantObligationPeriod.ts';

const day = (value) => new Date(`${value}T12:00:00.000Z`);

test('obligationBucket uses inclusive 120-day boundaries', () => {
  assert.equal(obligationBucket('2026-01-01', '2026-12-31', day('2026-05-01')), 'first');
  assert.equal(obligationBucket('2026-01-01', '2026-12-31', day('2026-05-02')), 'middle');
  assert.equal(obligationBucket('2026-01-01', '2026-12-31', day('2026-09-02')), 'last');
  assert.equal(obligationBucket('2026-01-01', '2026-12-31', day('2027-01-01')), 'outside');
});

test('first bucket wins when first and last windows overlap', () => {
  assert.equal(obligationBucket('2026-01-01', '2026-06-01', day('2026-03-01')), 'first');
});

test('missing or invalid period dates do not produce a bucket', () => {
  assert.equal(obligationBucket(undefined, '2026-12-31', day('2026-06-01')), null);
  assert.equal(obligationBucket('2026-02-30', '2026-12-31', day('2026-06-01')), null);
  assert.equal(obligationBucket('2026-01-01extra', '2026-12-31', day('2026-06-01')), null);
});

test('counts include zero-valued buckets and ignore unrecorded periods', () => {
  assert.deepEqual(countObligationBuckets(['first', 'outside', null]), {
    first: 1,
    middle: 0,
    last: 0,
    outside: 1,
  });
});

test('parseObligationKey only accepts known bucket keys', () => {
  assert.equal(parseObligationKey('last'), 'last');
  assert.equal(parseObligationKey('unknown'), undefined);
  assert.equal(parseObligationKey(null), undefined);
});
