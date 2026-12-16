import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import {
  ensureMpaIntakeSchema,
  readMpaIntakeSettings,
  receiveMpaEmail,
} from '../dist/mpaIntake.js';

const email = {
  from: 'sender@example.org',
  to: ['intake@example.net'],
  cc: ['copy@example.net'],
  subject: 'Payment request',
  textBody: 'Plain body',
  htmlBody: '<p>HTML body</p>',
  attachments: [
    { filename: 'request.pdf', contentType: 'application/pdf', content: Buffer.from('pdf bytes') },
  ],
};

test('reads intake settings and normalizes allowed sender domains', () => {
  const settings = readMpaIntakeSettings({
    PAM_MPA_PROCESSING: ' TRUE ',
    PAM_MPA_ALLOWED_SENDER_DOMAINS: ' Example.org, ,EXAMPLE.NET ',
    PAM_MPA_INTAKE_ADDRESS: ' intake@example.net ',
  });

  assert.equal(settings.processing, true);
  assert.deepEqual(settings.allowedSenderDomains, ['example.org', 'example.net']);
  assert.equal(settings.intakeAddress, 'intake@example.net');
});

test('stores an email and its attachment when intake is switched off', () => {
  const db = new DatabaseSync(':memory:');
  try {
    ensureMpaIntakeSchema(db);
    const result = receiveMpaEmail(
      db,
      { processing: false, allowedSenderDomains: ['example.org'], intakeAddress: 'intake@example.net' },
      email,
      new Date('2026-01-02T03:04:05.000Z'),
    );

    assert.equal(result.processed, false);
    assert.equal(result.outcome, 'intake-off');
    const stored = db.prepare('SELECT FROM_ADDRESS, TO_ADDRESSES, CC_ADDRESSES, SUBJECT, BODY_TEXT, BODY_HTML, PROCESSED FROM PAM_EMAIL_RECEIVED WHERE ID = ?').get(result.emailId);
    assert.deepEqual(
      [stored.FROM_ADDRESS, stored.TO_ADDRESSES, stored.CC_ADDRESSES, stored.SUBJECT, stored.BODY_TEXT, stored.BODY_HTML, stored.PROCESSED],
      ['sender@example.org', 'intake@example.net', 'copy@example.net', 'Payment request', 'Plain body', '<p>HTML body</p>', 0],
    );
    const attachment = db.prepare('SELECT FILE_NAME, CONTENT_TYPE, SIZE_BYTES, CONTENT FROM PAM_EMAIL_RECEIVED_ATTACHMENT WHERE EMAIL_RECEIVED_ID = ?').get(result.emailId);
    assert.deepEqual(
      [attachment.FILE_NAME, attachment.CONTENT_TYPE, attachment.SIZE_BYTES, Buffer.from(attachment.CONTENT).toString()],
      ['request.pdf', 'application/pdf', 9, 'pdf bytes'],
    );
  } finally {
    db.close();
  }
});

test('stores and ignores email from a sender domain outside the allow-list', () => {
  const db = new DatabaseSync(':memory:');
  try {
    ensureMpaIntakeSchema(db);
    const result = receiveMpaEmail(
      db,
      { processing: true, allowedSenderDomains: ['allowed.example'], intakeAddress: 'intake@example.net' },
      email,
    );

    assert.equal(result.processed, false);
    assert.equal(result.outcome, 'sender-domain-not-allowed');
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM PAM_EMAIL_RECEIVED').get().count, 1);
  } finally {
    db.close();
  }
});
