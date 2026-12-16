import test from 'node:test';
import assert from 'node:assert/strict';
import { closeoutEligibility } from '../dist/closeoutAlerts.js';

const completeGrant = {
  status: 'ACTIVE',
  projectPeriodEnd: '2024-02-18',
  documentStatuses: ['ACTIVE'],
  allSf425ReportsComplete: true,
};

test('eligible closeout reports days since the grant end date', () => {
  const result = closeoutEligibility(completeGrant, '2024-02-20');
  assert.equal(result.eligible, true);
  assert.equal(result.daysSinceEnd, 2);
});

test('a closed grant is not eligible', () => {
  const result = closeoutEligibility({ ...completeGrant, status: 'CLOSED' }, '2024-02-20');
  assert.equal(result.eligible, false);
});

test('a closed document number makes the grant ineligible', () => {
  const result = closeoutEligibility(
    { ...completeGrant, documentStatuses: ['ACTIVE', 'CLOSED'] },
    '2024-02-20'
  );
  assert.equal(result.eligible, false);
});

test('incomplete SF-425 reports make the grant ineligible', () => {
  const result = closeoutEligibility(
    { ...completeGrant, allSf425ReportsComplete: false },
    '2024-02-20'
  );
  assert.equal(result.eligible, false);
});
