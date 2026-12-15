import test from 'node:test';
import assert from 'node:assert/strict';
import { ALERT_RULES } from '../dist/nightlyAlertRefresh.js';

function database({ projectEnd = '2030-12-31', currentBudgetEnd = '2025-06-01', remaining = 100 } = {}) {
  const rows = {
    grant_record: [{ id: 1, fain: 'FAIN-1', projectEnd }],
    grant_document_budget: [
      { grantId: 1, documentNumber: 'DOC-OLD', budgetStart: '2022-01-01', budgetEnd: '2024-12-31' },
      { grantId: 1, documentNumber: 'DOC-CURRENT', budgetStart: '2025-01-01', budgetEnd: currentBudgetEnd },
    ],
    grant_pms_fco_line: [
      { grantId: 1, documentNumber: 'DOC-OLD', documentStatus: 'OPEN', authorized: remaining, disbursed: 0, expired: 0 },
    ],
  };

  return {
    prepare(sql) {
      const table = Object.keys(rows).find((name) => sql.includes(`FROM ${name}`));
      return { all: () => (table ? rows[table] : []) };
    },
  };
}

function evaluate(db, now) {
  const rule = ALERT_RULES.find((candidate) => candidate.code === 'CARRYOVER_AVAILABLE');
  return rule.evaluate(db, now).map((candidate) => ({ subjectKey: candidate.subjectKey, grantFain: candidate.grantFain }));
}

test('raises Carryover Available when an earlier document has remaining funds and the current budget is not in the grant final year', () => {
  const candidates = evaluate(database(), new Date('2026-01-01T12:00:00Z'));
  assert.deepEqual(candidates, [{ subjectKey: 'FAIN-1', grantFain: 'FAIN-1' }]);
});

test('does not raise Carryover Available when the current budget ends in the grant final year', () => {
  const candidates = evaluate(
    database({ projectEnd: '2030-12-31', currentBudgetEnd: '2030-06-30' }),
    new Date('2026-01-01T12:00:00Z'),
  );
  assert.deepEqual(candidates, []);
});

test('does not raise Carryover Available when no earlier document has positive remaining funds', () => {
  const candidates = evaluate(database({ remaining: 0 }), new Date('2026-01-01T12:00:00Z'));
  assert.deepEqual(candidates, []);
});
