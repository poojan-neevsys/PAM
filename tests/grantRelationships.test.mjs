import test from 'node:test';
import assert from 'node:assert/strict';
import { grantRelatedRecords } from '../dist/grantRelationships.js';

test('grantRelatedRecords returns undefined when the grant is absent', () => {
  const store = { readGrantRelationshipRows: () => undefined };
  assert.equal(grantRelatedRecords(store, 42), undefined);
});

test('grantRelatedRecords requests the selected grant and normalizes report and alert values', () => {
  let requestedId;
  const store = {
    readGrantRelationshipRows(id) {
      requestedId = id;
      return {
        grant: { id: 7, fain: 'F-7', recipient: 'Recipient', uei: 'UEI-7', grantProgram: 'Program', programOffice: 'Office', portfolio: 'Portfolio' },
        pmsSummary: [],
        pmsLines: [],
        sf425Reports: [
          { id: 1, documentNumber: 'DOC-1', reportingPeriod: 'FY', dueDate: '2026-01-01', submitted: 1, status: 'Filed' },
          { id: 2, documentNumber: 'DOC-2', reportingPeriod: 'FY', dueDate: '2026-02-01', submitted: 0, status: 'Open' },
        ],
        applications: [],
        recipientRegistrations: [],
        assignments: [],
        alerts: [{ alertType: 'not in catalogue', documentNumber: 'DOC-1' }],
        paymentRequests: [],
        paymentRequestEmails: [],
        paymentRequestHistory: [],
        paymentReviewInboxEmails: [],
      };
    },
  };

  const result = grantRelatedRecords(store, 7);
  assert.equal(requestedId, 7);
  assert.equal(result.grant.id, 7);
  assert.equal(result.sf425Reports[0].submitted, true);
  assert.equal(result.sf425Reports[1].submitted, false);
  assert.equal(result.alerts[0].alertType, 'not in catalogue');
  assert.equal(result.alerts[0].alertTypeId, null);
});
