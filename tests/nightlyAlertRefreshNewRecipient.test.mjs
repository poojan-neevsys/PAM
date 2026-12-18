import test from 'node:test';
import assert from 'node:assert/strict';
import { newRecipientCandidates } from '../dist/nightlyAlertRefresh.js';

const today = '2025-12-31';

function grant(grantId, overrides = {}) {
  return {
    grantId,
    recipient: 'Recipient A',
    status: 'ACTIVE',
    projectStart: '2025-12-01',
    projectEnd: '2026-11-30',
    ...overrides,
  };
}

function budget(grantId, budgetStart) {
  return {
    grantId,
    documentNumber: `DOC-${grantId}`,
    budgetStart,
    budgetEnd: '2026-11-30',
  };
}

test('raises one recipient candidate when all active grants are new and closed grants ended at least 1460 days ago', () => {
  const candidates = newRecipientCandidates(
    [
      grant(1, { projectStart: '2024-12-31' }),
      grant(2, { projectStart: '2025-06-01' }),
      grant(3, { status: 'CLOSED', projectEnd: '2022-01-01' }),
    ],
    [budget(1, '2024-12-31'), budget(2, '2025-06-01')],
    today,
  );

  assert.deepEqual(candidates, [{ subjectKey: 'Recipient A', grantFain: null }]);
});

test('does not raise when any active grant is not new', () => {
  const candidates = newRecipientCandidates(
    [grant(1, { projectStart: '2024-12-31' }), grant(2, { projectStart: '2023-12-31' })],
    [budget(1, '2024-12-31'), budget(2, '2023-12-31')],
    today,
  );

  assert.deepEqual(candidates, []);
});

test('does not raise when a closed grant ended less than 1460 days ago', () => {
  const candidates = newRecipientCandidates(
    [grant(1, { projectStart: '2024-12-31' }), grant(2, { status: 'CLOSED', projectEnd: '2022-01-02' })],
    [budget(1, '2024-12-31')],
    today,
  );

  assert.deepEqual(candidates, []);
});
