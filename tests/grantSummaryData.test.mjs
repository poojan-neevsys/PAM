import test from 'node:test';
import assert from 'node:assert/strict';
import { ContactStore } from '../dist/contactStore.js';

test('listGrants exposes summary fields and the budget period for its current document', () => {
  const store = new ContactStore(':memory:');
  try {
    const insert = store.db.prepare(`
      INSERT INTO grant_record (
        fain, status, region, grant_program, program_office, recipient,
        funding_opportunity_number, project_period_start, project_period_end
      ) VALUES (?, 'O', ?, ?, ?, ?, ?, ?, ?)
    `);
    const result = insert.run(
      'FAIN-123', 'Region 1', 'Program A', 'Office A', 'Recipient A',
      'FOA-456', '2025-01-01', '2027-12-31'
    );
    const grantId = Number(result.lastInsertRowid);
    const today = new Date().toISOString().slice(0, 10);
    const end = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    store.addDocumentBudget(grantId, 'DOC-789', today, end);

    const grant = store.getGrant(grantId);
    assert.ok(grant);
    const summaryData = {
      fain: grant.fain,
      fundingOpportunityNumber: grant.fundingOpportunityNumber,
      projectPeriodStart: grant.projectPeriodStart,
      projectPeriodEnd: grant.projectPeriodEnd,
      currentDocumentNumber: grant.currentDocumentNumber,
      currentBudgetStart: grant.currentBudgetStart,
      currentBudgetEnd: grant.currentBudgetEnd,
    };
    assert.deepEqual(summaryData, {
      fain: 'FAIN-123',
      fundingOpportunityNumber: 'FOA-456',
      projectPeriodStart: '2025-01-01',
      projectPeriodEnd: '2027-12-31',
      currentDocumentNumber: 'DOC-789',
      currentBudgetStart: today,
      currentBudgetEnd: end,
    });
  } finally {
    store.close();
  }
});
