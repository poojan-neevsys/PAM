import test from 'node:test';
import assert from 'node:assert/strict';
import { nccPastEndCandidates } from '../dist/nightlyAlertRefresh.js';

const ncc = (overrides = {}) => ({
  applicationNumber: 'APP-1',
  grantId: 1,
  fain: 'FAIN-1',
  status: 'Open',
  grantStatus: 'ACTIVE',
  projectEnd: '2026-01-01',
  ...overrides,
});

const budget = (overrides = {}) => ({
  grantId: 1,
  documentNumber: 'DOC-1',
  budgetStart: '2025-01-01',
  budgetEnd: '2025-12-31',
  ...overrides,
});

const subjects = (rows, budgets, today) =>
  nccPastEndCandidates(rows, budgets, today).map(({ subjectKey, grantFain }) => ({ subjectKey, grantFain }));

test('raises NCC Past End Date for each qualifying condition and excludes complete NCCs', () => {
  const rows = [
    ncc({ applicationNumber: 'CLOSED', grantStatus: ' closed ' }),
    ncc({ applicationNumber: 'END-TODAY', projectEnd: '2025-06-15' }),
    ncc({ applicationNumber: 'LAST-BUDGET', projectEnd: '2026-01-01' }),
    ncc({ applicationNumber: 'COMPLETE', status: ' Complete ', grantStatus: 'C', projectEnd: '2025-01-01' }),
    ncc({ applicationNumber: 'NO-CONDITION', grantId: 2 }),
  ];
  const budgets = [
    budget({ grantId: 1, budgetEnd: '2026-01-01' }),
    budget({ grantId: 2, budgetEnd: '2025-12-31' }),
  ];

  assert.deepEqual(subjects(rows, budgets, '2025-06-15'), [
    { subjectKey: 'CLOSED', grantFain: 'FAIN-1' },
    { subjectKey: 'END-TODAY', grantFain: 'FAIN-1' },
    { subjectKey: 'LAST-BUDGET', grantFain: 'FAIN-1' },
  ]);
});

test('does not treat a future budget ending before the grant end as the last budget period', () => {
  assert.deepEqual(
    subjects([ncc()], [budget({ budgetEnd: '2025-12-31' })], '2025-06-15'),
    []
  );
});
