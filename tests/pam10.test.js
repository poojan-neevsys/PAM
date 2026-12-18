const test = require('node:test');
const assert = require('node:assert/strict');
const { parseEml } = require('../dist/emlParser.js');
const { parseSimulatedEmail, intakeResultText, decisionResultText } = require('../dist/SimulatePmsEmail.js');

test('parseEml reads message headers, text body, and a MIME attachment', () => {
  const eml = [
    'From: Tester <tester@example.gov>',
    'To: intake@example.gov',
    'Subject: Payment request',
    'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="pam-boundary"',
    '',
    '--pam-boundary',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: quoted-printable',
    '',
    'Please review this request.',
    '--pam-boundary',
    'Content-Type: application/pdf; name="request.pdf"',
    'Content-Disposition: attachment; filename="request.pdf"',
    'Content-Transfer-Encoding: base64',
    '',
    'cGRm',
    '--pam-boundary--',
    '',
  ].join('\r\n');

  const parsed = parseEml(Buffer.from(eml));
  assert.equal(parsed.from, 'Tester <tester@example.gov>');
  assert.deepEqual(parsed.to, ['intake@example.gov']);
  assert.equal(parsed.subject, 'Payment request');
  assert.equal(parsed.textBody, 'Please review this request.');
  assert.deepEqual(parsed.attachments, [{ filename: 'request.pdf', contentType: 'application/pdf', contentBase64: 'cGRm' }]);
});

test('parseSimulatedEmail accepts a valid intake email and optional attachment', () => {
  const form = new URLSearchParams({
    kind: 'intake',
    from: 'tester@example.gov',
    subject: 'Payment request',
    body: 'Please review this request.',
    attachmentName: 'request.txt',
    attachmentType: 'text/plain',
    attachmentBase64: 'aGVsbG8=',
  });

  const parsed = parseSimulatedEmail(form);
  assert.deepEqual(parsed.errors, {});
  assert.equal(parsed.input.kind, 'intake');
  assert.deepEqual(parsed.input.attachment, {
    filename: 'request.txt',
    contentType: 'text/plain',
    contentBase64: 'aGVsbG8=',
  });
});

test('simulation result helpers report created requests and already-submitted decisions', () => {
  const intake = intakeResultText({ processed: true, paymentRequestId: 'PA-00000001-20261218', outcome: 'processed' }, 'Needs Routing');
  assert.equal(intake.tone, 'success');
  assert.match(intake.text, /PA-00000001-20261218/);
  assert.match(intake.text, /Needs Routing/);

  const decision = decisionResultText({ outcome: 'already-submitted', paymentRequestId: 'PA-00000001-20261218', action: null });
  assert.equal(decision.tone, 'refused');
  assert.match(decision.text, /already been submitted/);
});
