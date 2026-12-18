import test from 'node:test';
import assert from 'node:assert/strict';
import { newRecipientGrantCandidates } from '../dist/nightlyAlertRefresh.js';

 test('emits a grant candidate for every grant of a qualifying recipient', () => {
  const rows = [
    {
      grantId: 1,
      fain: 'FAIN-1',
      recipient: 'Recipient A',
      status: 'ACTIVE',
      projectStart: '2025-12-31',
      projectEnd: '2026-12-30',
    },
    {
      grantId: 2,
      fain: 'FAIN-2',
      recipient: 'Recipient A',
      status: 'CLOSED',
      projectStart: '2018-01-01',
      projectEnd: '2021-12-31',
    },
  ];
  const budgets = [
    { grantId: 1, documentNumber: 'DOC-1', budgetStart: '2025-12-31', budgetEnd: '2026-12-30' },
  ];

  const candidates = newRecipientGrantCandidates(rows, budgets, '2025-12-31');

  assert.deepEqual(candidates, [
    { subjectKey: 'FAIN-1', grantFain: 'FAIN-1' },
    { subjectKey: 'FAIN-2', grantFain: 'FAIN-2' },
  ]);
});
