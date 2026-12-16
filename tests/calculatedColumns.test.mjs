import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CALC_IS_CURRENT_DOC_NUM,
  CALC_PMS_STATUS_READABLE,
  CALC_TOTAL_REMAINING,
  calcIsCurrentDocNum,
  calcPmsStatusReadable,
  calcTotalRemaining,
  calculatedColumnsForLine,
} from '../src/calculatedColumns.ts';

test('calcPmsStatusReadable normalizes statuses and handles blank values', () => {
  assert.equal(calcPmsStatusReadable(' C '), 'CLOSED');
  assert.equal(calcPmsStatusReadable(' pending '), 'PENDING');
  assert.equal(calcPmsStatusReadable(null), '');
});

test('calcTotalRemaining subtracts disbursed and expired amounts and clamps at zero', () => {
  assert.equal(calcTotalRemaining(100, 20, 10), 70);
  assert.equal(calcTotalRemaining(100, 120, 0), 0);
  assert.equal(calcTotalRemaining(100, 20, null), 80);
  assert.equal(calcTotalRemaining(0, 0, 0), 0);
});

test('calcIsCurrentDocNum marks CLOSED documents as not current', () => {
  assert.equal(calcIsCurrentDocNum(' closed '), 0);
  assert.equal(calcIsCurrentDocNum('OPEN'), 1);
  assert.equal(calcIsCurrentDocNum(null), 1);
});

test('calculatedColumnsForLine returns the calculated values keyed by column name', () => {
  const values = calculatedColumnsForLine({
    pmsStatus: 'C',
    authorized: 100,
    disbursed: 20,
    expired: 10,
    documentStatus: 'CLOSED',
  });
  assert.deepEqual(values, {
    [CALC_PMS_STATUS_READABLE]: 'CLOSED',
    [CALC_TOTAL_REMAINING]: 70,
    [CALC_IS_CURRENT_DOC_NUM]: 0,
  });
});
