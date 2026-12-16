import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { ensureMpaIntakeSchema, receiveMpaEmail } from '../dist/mpaIntake.js';

const settings = {
  processing: true,
  allowedSenderDomains: ['pms.example'],
  intakeAddress: 'intake@example.test',
};

const email = {
  from: 'sender@pms.example',
  to: ['intake@example.test'],
  cc: [],
  subject: 'Payment request',
  textBody: 'Request details',
  htmlBody: '',
  attachments: [],
};

test('creates an unlocated-grant request, records its history, then invokes routing', () => {
  const db = new DatabaseSync(':memory:');
  try {
    ensureMpaIntakeSchema(db);
    let routed = false;
    const receivedAt = new Date('2026-01-02T03:04:05.000Z');
    const result = receiveMpaEmail(db, settings, email, receivedAt, false, (requestId, status) => {
      assert.equal(status, 'Needs Routing');
      const history = db.prepare(
        'SELECT EVENT_TYPE FROM PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY WHERE REQUEST_ID = ?'
      ).get(requestId);
      assert.equal(history?.EVENT_TYPE, 'Request Created');
      routed = true;
    });

    assert.equal(result.processed, true);
    assert.equal(result.paymentRequestId, 'PA-00000001-20260102');
    assert.equal(routed, true);
    const request = db.prepare(
      'SELECT STATUS, RECEIVED_AT, DECISION_KEY, REQUEST_REF FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?'
    ).get(result.requestId);
    assert.equal(request?.STATUS, 'Needs Routing');
    assert.equal(request?.RECEIVED_AT, receivedAt.toISOString());
    assert.match(request?.DECISION_KEY ?? '', /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    assert.equal(request?.REQUEST_REF, result.paymentRequestId);
  } finally {
    db.close();
  }
});
