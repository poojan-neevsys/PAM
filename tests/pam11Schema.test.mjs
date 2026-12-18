import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ContactStore } from '../dist/contactStore.js';

test('grant UEI history, grant financial fields, and SF-425 fields are stored and read', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pam11-schema-'));
  const path = join(dir, 'pam.db');
  const store = new ContactStore(path);
  try {
    const db = new DatabaseSync(path);
    try {
      const grantColumns = db.prepare('PRAGMA table_info(grant_record)').all().map((row) => row.name);
      for (const column of ['total_award_amount', 'total_obligated', 'total_drawn_down', 'available_balance', 'current_budget_start', 'current_budget_end']) {
        assert.ok(grantColumns.includes(column), `grant_record is missing ${column}`);
      }
      const contactColumns = db.prepare('PRAGMA table_info(contact)').all().map((row) => row.name);
      for (const column of ['role', 'contact_type', 'source_system', 'job_title', 'active']) {
        assert.ok(contactColumns.includes(column), `contact is missing ${column}`);
      }
      const reportColumns = db.prepare('PRAGMA table_info(grant_ffr_report)').all().map((row) => row.name);
      for (const column of ['received_date', 'review_status', 'reviewer', 'days_in_review', 'compliance_status']) {
        assert.ok(reportColumns.includes(column), `grant_ffr_report is missing ${column}`);
      }
      db.prepare("INSERT INTO grant_record (fain, status, recipient, uei) VALUES (?, ?, ?, ?)").run('FAIN-1', 'Open', 'Recipient One', 'UEI-OLD');
      db.prepare(`UPDATE grant_record SET total_award_amount = ?, total_obligated = ?, total_drawn_down = ?, available_balance = ?,
        current_budget_start = ?, current_budget_end = ? WHERE fain = ?`).run(1000, 800, 300, 500, '2025-10-01', '2026-09-30', 'FAIN-1');
    } finally {
      db.close();
    }

    const grantId = 1;
    assert.deepEqual(store.listGrantUeis(grantId).map((row) => ({ uei: row.uei, startDate: row.startDate, isCurrent: row.isCurrent })), [
      { uei: 'UEI-OLD', startDate: '', isCurrent: true },
    ]);
    assert.equal(store.setGrantUei(grantId, 'UEI-NEW', ''), true);
    assert.deepEqual(store.listGrantUeis(grantId).map((row) => ({ uei: row.uei, isCurrent: row.isCurrent })), [
      { uei: 'UEI-NEW', isCurrent: true },
      { uei: 'UEI-OLD', isCurrent: false },
    ]);

    const financial = store.grantFinancialDetails(grantId);
    assert.ok(financial);
    assert.deepEqual({
      totalAwardAmount: financial.totalAwardAmount,
      totalObligated: financial.totalObligated,
      totalDrawnDown: financial.totalDrawnDown,
      availableBalance: financial.availableBalance,
      currentBudgetStart: financial.currentBudgetStart,
      currentBudgetEnd: financial.currentBudgetEnd,
      gsModule: financial.gsModule,
    }, {
      totalAwardAmount: 1000,
      totalObligated: 800,
      totalDrawnDown: 300,
      availableBalance: 500,
      currentBudgetStart: '2025-10-01',
      currentBudgetEnd: '2026-09-30',
      gsModule: 'GMM',
    });
    assert.match(financial.updatedAt, /^\d{4}-\d{2}-\d{2}T/);

    store.addFfrReport(grantId, {
      documentNumber: 'DOC-1',
      reportingPeriod: '2025-09-30',
      reportingFrequency: 'Semi-Annual',
      dueDate: '2025-11-30',
      receivedDate: '2025-11-10',
      reviewStatus: 'Accepted',
      reviewer: 'Reviewer One',
      daysInReview: 12,
      complianceStatus: 'Compliant',
    });
    const report = store.listAllFfrReports()[0];
    assert.deepEqual(
      {
        receivedDate: report.receivedDate,
        reviewStatus: report.reviewStatus,
        reviewer: report.reviewer,
        daysInReview: report.daysInReview,
        complianceStatus: report.complianceStatus,
      },
      {
        receivedDate: '2025-11-10',
        reviewStatus: 'Accepted',
        reviewer: 'Reviewer One',
        daysInReview: 12,
        complianceStatus: 'Compliant',
      }
    );
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
