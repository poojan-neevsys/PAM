const { test } = require('node:test');
const assert = require('node:assert/strict');

 test('completing a sent-email audit stores its fields and creates grant and recipient history events', async () => {
  const { ContactStore } = await import('../dist/contactStore.js');
  const store = new ContactStore(':memory:');
  try {
    const id = store.beginEmailAudit({
      grantIds: [42], recipient: 'Example Recipient', senderName: 'Sender', senderEmail: 'sender@example.com',
      to: 'to@example.com', cc: 'cc@example.com', bcc: 'bcc@example.com', subject: 'Update', body: 'Message body',
      templateType: 'Reminder', testMode: false,
    });
    store.markEmailSent(id);
    store.completeEmailAudit(id);

    const row = store.db.prepare('SELECT sender_name, sender_email, to_addresses, cc_addresses, bcc_addresses, subject, body, template_type, sent_at FROM pam_email_sent').get();
    assert.deepEqual(
      [row.sender_name, row.sender_email, row.to_addresses, row.cc_addresses, row.bcc_addresses, row.subject, row.body, row.template_type],
      ['Sender', 'sender@example.com', 'to@example.com', 'cc@example.com', 'bcc@example.com', 'Update', 'Message body', 'Reminder'],
    );
    assert.ok(typeof row.sent_at === 'string' && row.sent_at !== '');
    assert.deepEqual(store.listEvents('grant', 'g-42').map((event) => event.eventType), ['Sent Email']);
    assert.deepEqual(store.listEvents('recipient', 'Example Recipient').map((event) => event.eventType), ['Sent Email']);
  } finally {
    store.db.close();
  }
});
