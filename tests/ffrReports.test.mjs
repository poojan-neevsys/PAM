import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ContactStore } from '../src/contactStore.ts';

test('listFfrReports defaults to unsubmitted reports and includeAll adds submitted reports', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pam-ffr-'));
  const store = new ContactStore(join(dir, 'pam.db'));
  try {
    store.db.prepare("INSERT INTO grant_record (fain, status) VALUES (?, ?)").run('FAIN-1', 'O');
    const grantId = Number(store.db.prepare('SELECT id FROM grant_record WHERE fain = ?').get('FAIN-1').id);

    store.addFfrReport(grantId, {
      documentNumber: 'DOC-OPEN',
      reportingPeriod: '2026',
      reportingFrequency: 'Annual',
      dueDate: '2026-09-30',
      submitted: false,
    });
    store.addFfrReport(grantId, {
      documentNumber: 'DOC-PAST',
      reportingPeriod: '2025',
      reportingFrequency: 'Annual',
      dueDate: '2025-09-30',
      submitted: true,
      submitDate: '2025-09-20',
      agencyReviewDate: '2025-10-01',
      status: 'Accepted',
    });
    store.setAlertDocument(grantId, 'SF-425 Delinquent', 'DOC-OPEN');

    const open = store.listFfrReports(grantId).map((r) => ({
      documentNumber: r.documentNumber,
      submitted: r.submitted,
      alerts: r.alerts,
    }));
    assert.deepEqual(open, [{
      documentNumber: 'DOC-OPEN',
      submitted: false,
      alerts: ['SF-425 Delinquent'],
    }]);

    const all = store.listFfrReports(grantId, true).map((r) => ({
      documentNumber: r.documentNumber,
      submitted: r.submitted,
      submitDate: r.submitDate,
      agencyReviewDate: r.agencyReviewDate,
      status: r.status,
    }));
    assert.deepEqual(all, [
      {
        documentNumber: 'DOC-PAST',
        submitted: true,
        submitDate: '2025-09-20',
        agencyReviewDate: '2025-10-01',
        status: 'Accepted',
      },
      {
        documentNumber: 'DOC-OPEN',
        submitted: false,
        submitDate: '',
        agencyReviewDate: '',
        status: '',
      },
    ]);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
