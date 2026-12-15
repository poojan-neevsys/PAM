import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALERT_TYPE_CATALOGUE,
  CALCULATED_ALERT_TYPES,
  alertDisplayLabel,
  alertGridTag,
  alertTypeById,
} from '../src/alertCatalogue.ts';

test('catalogue contains the required IDs and names in order', () => {
  assert.deepEqual(
    ALERT_TYPE_CATALOGUE.map(({ id, name }) => [id, name]),
    [
      [1, 'No GMO'],
      [2, 'No GMS'],
      [3, 'SF-425 Delinquent'],
      [4, 'SF-425 Delinquent 14+ Days'],
      [5, 'SF-425 Review'],
      [6, 'SF-425 Review 14+ Days'],
      [7, 'UEI Exp 60 Days'],
      [8, 'UEI Exp 30 Days'],
      [9, 'UEI Expired'],
      [10, 'PAA Active 45+ Days'],
      [11, 'PAA Active 1+ Year'],
      [12, 'PAA Past End Date'],
      [13, 'PAA Open'],
      [14, 'NCC 90 Days Until Close'],
      [15, 'NCC 30 Days Until Close'],
      [16, 'NCC Past End Date'],
      [17, 'NCC Open'],
      [18, 'No Draw 120 Days'],
      [19, 'No Draw 90 Days'],
      [20, 'No Draw 180+ Days'],
      [21, 'Full Draw 120 Days'],
      [22, 'No PO'],
      [23, 'No PAO'],
      [24, 'Carryover Available'],
      [25, 'Closeout Ready'],
      [26, 'Closeout Period'],
      [27, 'Closeout Past Due'],
      [28, 'UEI Exp 120 Days'],
    ],
  );
  assert.equal(alertTypeById(1)?.name, 'No GMO');
  assert.equal(alertTypeById(28)?.name, 'UEI Exp 120 Days');
  assert.equal(alertTypeById(0), undefined);
});

test('calculated alerts include all required types', () => {
  assert.deepEqual(
    CALCULATED_ALERT_TYPES.map(({ name }) => name),
    [
      'New Recipient',
      'UEI Registration Missing',
      'PmtReq Needs Routing',
      'PmtReq Overdue',
      'PmtReq Due Soon',
      'PmtReq Pending',
    ],
  );
});

test('display labels and grid tags use the current alert wording', () => {
  assert.equal(alertDisplayLabel('Full Draw 120 Days'), 'Full Drawdown in 120 Days');
  assert.equal(alertDisplayLabel('UEI Exp 120 Days'), 'UEI Expiring in 120 / 60 / 30 Days');
  assert.equal(alertDisplayLabel('UEI Exp 60 Days'), 'UEI Expiring in 120 / 60 / 30 Days');
  assert.equal(alertDisplayLabel('No Draw 90 Days'), 'No Drawdown in 90 / 120 / 180 Days');
  assert.equal(alertGridTag('UEI Exp 120 Days'), 'UEI Exp 120 Days');
});
