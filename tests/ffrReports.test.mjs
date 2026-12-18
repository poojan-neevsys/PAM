import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ContactStore } from '../dist/contactStore.js';
import { ensureAlertSchema } from '../dist/nightlyAlertRefresh.js';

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
    // AB#FIX-02: the SF-425 alert is the GMPA_ALERT row the nightly refresh writes on the report's document number.
    ensureAlertSchema(store.db);
    store.db.prepare("INSERT INTO GMPA_ALERT_TYPE (CODE, NAME, SUBJECT_KIND) VALUES ('SF425_DELINQUENT', 'SF-425 Delinquent', 'SF425')").run();
    store.db
      .prepare("INSERT INTO GMPA_ALERT (ALERT_TYPE_CODE, SUBJECT_KIND, SUBJECT_KEY, GRANT_FAIN, RAISED_AT) VALUES ('SF425_DELINQUENT', 'SF425', 'DOC-OPEN', 'FAIN-1', '2026-10-01')")
      .run();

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
