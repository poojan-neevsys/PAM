import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import net from 'node:net';
import { test } from 'node:test';
import { smtpMailer } from '../dist/mailer.js';

const envKeys = ['NODE_ENV', 'PAM_SMTP_HOST', 'PAM_SMTP_PORT', 'PAM_EMAIL_BCC', 'PAM_EMAIL_ADMINS', 'PAM_SMTP_USER', 'PAM_SMTP_PASSWORD'];

function setEnv(t, values) {
  const previous = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  for (const key of envKeys) delete process.env[key];
  Object.assign(process.env, values);
  t.after(() => {
    for (const key of envKeys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });
}

class FakeSocket extends EventEmitter {
  writes = [];
  setTimeout() {}
  end() {}
  write(value) {
    this.writes.push(value);
    queueMicrotask(() => this.emit('data', Buffer.from('250 ok\r\n')));
    return true;
  }
}

const mail = {
  from: { name: 'PAM', email: 'pam@example.test' },
  to: ['real-recipient@example.gov'],
  cc: ['another-real-recipient@example.test'],
  bcc: ['hidden-real-recipient@example.test'],
  subject: 'Notification',
  text: 'Test message',
};

test('non-production mail refuses to send when the test address list is empty', async (t) => {
  setEnv(t, {
    NODE_ENV: 'test',
    PAM_SMTP_HOST: 'smtp.example.test',
    PAM_EMAIL_BCC: 'shared@example.test',
    PAM_EMAIL_ADMINS: ' ; ',
  });
  let connected = false;
  t.mock.method(net, 'connect', () => {
    connected = true;
    throw new Error('should not connect');
  });

  await assert.rejects(smtpMailer(mail), /no test address is configured/);
  assert.equal(connected, false);
});

test('non-production mail sends only to the configured test addresses', async (t) => {
  setEnv(t, {
    NODE_ENV: 'test',
    PAM_SMTP_HOST: 'smtp.example.test',
    PAM_EMAIL_BCC: 'shared@example.test',
    PAM_EMAIL_ADMINS: 'qa-one@example.test; qa-two@example.test',
  });
  const socket = new FakeSocket();
  t.mock.method(net, 'connect', () => {
    queueMicrotask(() => socket.emit('data', Buffer.from('220 ready\r\n')));
    return socket;
  });

  await smtpMailer(mail);

  const smtpWrites = socket.writes.join('');
  assert.deepEqual(
    socket.writes.filter((line) => line.startsWith('RCPT TO:')),
    ['RCPT TO:<qa-one@example.test>\r\n', 'RCPT TO:<qa-two@example.test>\r\n'],
  );
  assert.match(smtpWrites, /To: qa-one@example\.test, qa-two@example\.test/);
  // Envelope and headers never carry the real recipients, and the shared mailbox is only the sender (ST-058), never a recipient.
  const envelopeAndHeaders = smtpWrites.split('\r\n\r\n')[0];
  assert.doesNotMatch(envelopeAndHeaders, /real-recipient@example\.gov|another-real-recipient@example\.test|hidden-real-recipient@example\.test/);
  assert.doesNotMatch(envelopeAndHeaders, /RCPT TO:<shared@example\.test>/);
  assert.match(envelopeAndHeaders, /MAIL FROM:<shared@example\.test>/);
  assert.doesNotMatch(envelopeAndHeaders, /^Cc:/m);
  // ST-060: the intended recipients are listed only in the body, for the test reviewer.
  assert.match(smtpWrites, /TEST MODE: this email was sent to test recipients only\.\r\nIntended To: real-recipient@example\.gov\r\n/);
});
