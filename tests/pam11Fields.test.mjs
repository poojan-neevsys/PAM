import assert from 'node:assert/strict';
import test from 'node:test';
import { ContactStore } from '../dist/contactStore.js';

test('stored grant financials and SF-425 metadata are returned as recorded', () => {
  const store = new ContactStore(':memory:');
  try {
    store.db.prepare(`
      INSERT INTO grant_record (
        fain, status, recipient, total_award_amount, total_obligated, total_drawn_down,
        available_balance, current_budget_start, current_budget_end, project_period_start, project_period_end
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('25-TEST-0001', 'ACTIVE', 'Test Recipient', 100000, 80000, 25000, 55000,
      '2025-10-01', '2026-09-30', '2025-10-01', '2029-09-30');

    const financials = store.getGrantStoredFinancials(1);
    assert.deepEqual(financials, {
      totalAwardAmount: 100000,
      totalObligated: 80000,
      totalDrawnDown: 25000,
      availableBalance: 55000,
      currentBudgetStart: '2025-10-01',
      currentBudgetEnd: '2026-09-30',
      projectPeriodStart: '2025-10-01',
      projectPeriodEnd: '2029-09-30',
    });

    store.addFfrReport(1, {
      documentNumber: 'DOC-TEST-1',
      reportingPeriod: '2025-12-31',
      reportingFrequency: 'Quarterly',
      dueDate: '2026-01-30',
      submitted: true,
      receivedDate: '2026-01-27',
      reviewStatus: 'In Review',
      reviewer: 'Reviewer A',
      daysInReview: 3,
      complianceStatus: 'In Compliance',
    });
    const [report] = store.listFfrReports(1, true);
    assert.equal(report.receivedDate, '2026-01-27');
    assert.equal(report.reviewStatus, 'In Review');
    assert.equal(report.reviewer, 'Reviewer A');
    assert.equal(report.daysInReview, 3);
    assert.equal(report.complianceStatus, 'In Compliance');
  } finally {
    store.close();
  }
});
