import assert from 'node:assert/strict';
import test from 'node:test';
import { nccOpenCandidates, paaOpenCandidates } from '../dist/nightlyAlertRefresh.js';
import { shownDaysSinceReceived } from '../dist/postAwardAmendments.js';

test('PAA Open is raised only when the open application has no other PAA alert', () => {
  const rows = [
    {
      applicationNumber: 'PAA-OPEN',
      fain: 'FAIN-1',
      dateReceived: '2024-01-01',
      status: 'Open',
      grantStatus: 'ACTIVE',
      projectEnd: '2030-01-01',
    },
    {
      applicationNumber: 'PAA-ALERTED',
      fain: 'FAIN-2',
      dateReceived: '2023-11-12',
      status: 'Open',
      grantStatus: 'ACTIVE',
      projectEnd: '2030-01-01',
    },
  ];

  assert.deepEqual(
    paaOpenCandidates(rows, '2024-01-01').map((candidate) => candidate.subjectKey),
    ['PAA-OPEN']
  );
});

test('NCC Open is raised only when the open application has no other NCC alert', () => {
  const nccs = [
    {
      applicationNumber: 'NCC-OPEN',
      grantId: 1,
      fain: 'FAIN-1',
      status: 'Open',
      projectEnd: '2030-01-01',
      grantStatus: 'ACTIVE',
    },
    {
      applicationNumber: 'NCC-ALERTED',
      grantId: 2,
      fain: 'FAIN-2',
      status: 'Open',
      projectEnd: '2030-01-01',
      grantStatus: 'ACTIVE',
    },
  ];
  const budgets = [
    { grantId: 1, documentNumber: 'DOC-1', budgetStart: '2020-01-01', budgetEnd: '2025-01-01' },
    { grantId: 2, documentNumber: 'DOC-2', budgetStart: '2020-01-01', budgetEnd: '2024-01-31' },
  ];

  assert.deepEqual(
    nccOpenCandidates(nccs, budgets, '2024-01-01').map((candidate) => candidate.subjectKey),
    ['NCC-OPEN']
  );
});

test('Days Since Received is calculated for a non-complete application on a non-closed grant', () => {
  assert.equal(shownDaysSinceReceived('2024-01-01', new Date('2024-01-11T12:00:00Z'), false, 'ACTIVE'), 10);
});

test('Days Since Received is blank for a complete application or a closed grant', () => {
  const today = new Date('2024-01-11T12:00:00Z');
  assert.equal(shownDaysSinceReceived('2024-01-01', today, true, 'ACTIVE'), null);
  assert.equal(shownDaysSinceReceived('2024-01-01', today, false, 'CLOSED'), null);
});
